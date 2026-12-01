const EPS = 1e-7;
const SECTION_LABEL = /^(?:intro(?:ductie|duction)?|interlud(?:e|ium)(?:\s+(?:\d+\)?|na solo))?|na solo|outro|[A-H]\)|\d{1,2}\))$/iu;
const INTRO_LABEL = /^intro(?:ductie|duction)?$/iu;
const VOICE_OOHS = 53; // MIDI program 54 in a one-based MusicXML midi-program value.
const sourceClef=part=>part.clef==='G'&&(part.clefLine??2)===2?'treble':part.clef==='F'&&(part.clefLine??4)===4?'bass':null;

function sourceBar(grid, beat) {
  if (!Number.isFinite(beat)) return -1;
  let low = 0, high = grid.length - 1;
  while (low <= high) {
    const middle = Math.floor((low + high) / 2), bar = grid[middle];
    if (beat < bar.start - EPS) high = middle - 1;
    else if (beat >= bar.start + bar.length - EPS) low = middle + 1;
    else return middle;
  }
  return -1;
}

function ownerRuns(owners, grid) {
  const runs = [];
  for (const [index, fragment] of owners.entries()) {
    if (!fragment) continue;
    const last = runs.at(-1);
    if (last?.partId === fragment.id && last.lastIndex === index - 1) {
      last.lastIndex = index;
      last.lastLabel = grid[index].label;
    } else {
      runs.push({ partId:fragment.id, name:fragment.name, firstIndex:index, lastIndex:index, firstLabel:grid[index].label, lastLabel:grid[index].label });
    }
  }
  return runs;
}

function withOrigin(parts, property) {
  return parts.flatMap(part => (part[property] || []).map(item => ({ ...item, recognizedPartId:part.id })))
    .sort((a, b) => a.beat - b.beat);
}

/** Recover one photographed lead sheet split by OCR section labels.
 * A common MIDI sound alone proves nothing. Every member must have a section
 * name, the same single treble or bass staff, and exclusive ownership of its active
 * bars. The introductory fragment must open the sheet and recur after a
 * later fragment. The recognized note events and written grid stay intact.
 */
export function mergeRecognizedLeadSheet(score) {
  const { recognition, origin, measures: grid, parts } = score || {};
  if (!recognition?.reviewRequired || recognition.leadSheetMerge || origin?.format !== 'PDF' || !Array.isArray(grid) || grid.length < 8 ||
    !Array.isArray(parts) || parts.length < 2 || parts.length > 12) return score;

  const intro = parts.filter(part => INTRO_LABEL.test(String(part.name || '').trim()));
  const clef=sourceClef(parts[0]);
  if (intro.length !== 1 || !clef || !score.key || !parts.every(part =>
    SECTION_LABEL.test(String(part.name || '').trim()) && part.instrument === 'other' && part.program === VOICE_OOHS &&
    sourceClef(part)===clef && part.percussion!==true && part.channel!==9 && part.key === score.key && !part.tuning?.length && part.notes?.length && Array.isArray(part.chords))) return score;

  const labels = new Set();
  let end = 0;
  for (const bar of grid) {
    if (!bar || !Number.isFinite(bar.start) || !Number.isFinite(bar.length) || bar.length <= 0 ||
      Math.abs(bar.start - end) > EPS || !/^\d+$/.test(String(bar.label)) || labels.has(String(bar.label))) return score;
    labels.add(String(bar.label));
    end = bar.start + bar.length;
  }

  const owners = Array(grid.length).fill(null);
  for (const part of parts) {
    for (const note of part.notes) {
      if (!Number.isFinite(note.duration) || note.duration <= 0 || (note.staff ?? 1) !== 1 || note.string != null || note.unpitched) return score;
      // A note crossing a measure line belongs to both sounding measures.
      const first = sourceBar(grid, note.beat), last = sourceBar(grid, note.beat + note.duration - 2 * EPS);
      if (first < 0 || last < first || owners.slice(first, last + 1).some(owner => owner && owner !== part)) return score;
      owners.fill(part, first, last + 1);
    }
    for (const item of [...part.chords, ...(part.graceNotes || [])]) {
      const index = sourceBar(grid, item.beat);
      if (index < 0 || owners[index] && owners[index] !== part || (item.staff ?? 1) !== 1) return score;
      owners[index] = part;
    }
  }

  const introPart = intro[0], firstOwner = owners.find(Boolean);
  const runs = ownerRuns(owners, grid);
  const firstSection = runs.find(run => run.partId !== introPart.id);
  const hasReturn = firstSection && runs.some(run => run.partId === introPart.id && run.firstIndex > firstSection.lastIndex);
  if (firstOwner !== introPart || !hasReturn || owners.filter(Boolean).length < grid.length * .7 || owners.filter(part => part === introPart).length < grid.length / 2) return score;

  const part = { ...introPart, id:'recognized-lead-sheet', name:'Melodie · herkende partituur', notes:withOrigin(parts, 'notes'), chords:withOrigin(parts, 'chords') };
  const graces = withOrigin(parts, 'graceNotes');
  if (graces.length) part.graceNotes = graces;
  const fragments = parts.map(({ id, name, notes, chords }) => ({ id, name, notes:notes.length, chords:chords.length }));
  return {
    ...score,
    parts:[part],
    recognition:{ ...recognition, leadSheetMerge:{ method:'exclusive-section-fragments', fragments, runs } },
    warnings:[...(score.warnings || []), 'De herkenner behandelde sectienamen als partijen. De opeenvolgende fragmenten staan nu in één partij. Controleer de noten, maatduren en akkoordnamen nog aan de scan.'],
  };
}
