import type { Note, Part, Score } from './music-model.ts';
import { scoreTempoPoints, tempoBeatAtSeconds, tempoSeconds } from './tempo.ts';

const INSTRUMENT_NOTE_SUPPORT = 8;
const LATERAL_ONSET_SECONDS = 0.025;
const PRIMARY_ONSET_SECONDS = 0.04;
const localSupportWindow = 1.8;

// GM programs and the equivalent names emitted by the local recognition model.
// Program numbers identify sounds, not the transposition of a physical instrument.
const descriptions: Readonly<Record<number, readonly [string, ...string[]]>> = {
  0: ['Piano', 'acoustic grand piano', 'grand piano'],
  6: ['Klavecimbel', 'harpsichord'],
  40: ['Viool', 'violin'],
  41: ['Altviool', 'viola'],
  42: ['Cello', 'violoncello'],
  43: ['Contrabas', 'contrabass', 'double bass'],
  45: ['Pizzicato strijkers', 'pizzicato strings'],
  46: ['Harp', 'orchestral harp'],
  47: ['Pauken', 'timpani'],
  48: ['Strijkersensemble', 'string ensemble', 'string ensemble 1'],
  49: ['Strijkersensemble 2', 'string ensemble 2'],
  56: ['Trompet', 'trumpet'],
  57: ['Trombone'],
  58: ['Tuba'],
  59: ['Gedempte trompet', 'muted trumpet'],
  60: ['Hoorn', 'horn', 'french horn'],
  64: ['Sopraansaxofoon', 'soprano sax', 'soprano saxophone'],
  65: ['Altsaxofoon', 'alto sax', 'alto saxophone'],
  66: ['Tenorsaxofoon', 'tenor sax', 'tenor saxophone'],
  67: ['Baritonsaxofoon', 'baritone sax', 'baritone saxophone'],
  68: ['Hobo', 'oboe'],
  69: ['Althobo', 'english horn', 'cor anglais'],
  70: ['Fagot', 'bassoon'],
  71: ['Klarinet', 'clarinet'],
  72: ['Piccolo'],
  73: ['Dwarsfluit', 'flute'],
  74: ['Blokfluit', 'recorder'],
};

type Evidence = 'reinforced' | 'contested' | 'recovered';
type Clock = ReturnType<typeof scoreTempoPoints>;

interface SoundingNote {
  note: Note;
  start: number;
  end: number;
}

interface Lane {
  part: Part;
  name?: string;
  program?: number;
  clock: Clock;
  notes: ByPitch;
  count: number;
}

interface ConfirmedNote extends SoundingNote {
  program: number;
}

type ByPitch<T extends SoundingNote = SoundingNote> = Map<number, T[]>;

function normalizedName(name: string) {
  return name
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function instrumentName(part: Part) {
  if (typeof part.program !== 'number') return undefined;
  const known = descriptions[part.program];
  if (!known || !known.some((candidate) => normalizedName(candidate) === normalizedName(part.name))) return undefined;
  return known[0];
}

function percussion(part: Part) {
  return part.percussion === true || part.channel === 9 || part.instrument === 'drums';
}

function indexNotes<T extends SoundingNote>(events: Iterable<T>): ByPitch<T> {
  const rows: ByPitch<T> = new Map();
  for (const event of events) {
    const samePitch = rows.get(event.note.midi) ?? [];
    samePitch.push(event);
    rows.set(event.note.midi, samePitch);
  }
  for (const group of rows.values()) group.sort((a, b) => a.start - b.start);
  return rows;
}

function soundingLane(score: Score, part: Part): Lane {
  const clock = scoreTempoPoints({ tempo: score.tempo, tempoMap: part.tempoMap ?? score.tempoMap });
  const name = percussion(part) ? undefined : instrumentName(part);
  const program = name && typeof part.program === 'number' ? part.program : undefined;
  const notes = indexNotes(
    percussion(part)
      ? []
      : part.notes.map((note) => ({
          note,
          start: tempoSeconds(clock, 0, note.beat),
          end: tempoSeconds(clock, 0, note.beat + note.duration),
        })),
  );
  return { part, name, program, clock, notes, count: part.notes.length };
}

/** More than one lane with the same GM number makes its identity ambiguous. */
function uniqueInstruments(lanes: readonly Lane[]) {
  const counts = new Map<number, number>();
  for (const lane of lanes) {
    const program = lane.part.program;
    if (typeof program === 'number' && !percussion(lane.part)) counts.set(program, 1 + (counts.get(program) ?? 0));
  }
  return new Map(
    lanes
      .filter(({ program }) => program !== undefined && counts.get(program) === 1)
      .map((lane) => [lane.program!, lane]),
  );
}

function lowerIndex<T extends SoundingNote>(events: readonly T[], timestamp: number) {
  let low = 0;
  let high = events.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (events[middle].start < timestamp) low = middle + 1;
    else high = middle;
  }
  return low;
}

function nearest<T extends SoundingNote>(
  index: ByPitch<T>,
  target: SoundingNote,
  tolerance: number,
  accept: (event: T) => boolean = () => true,
) {
  const notes = index.get(target.note.midi);
  if (!notes) return undefined;
  let best: T | undefined;
  let distance = Infinity;
  for (let i = lowerIndex(notes, target.start - tolerance); i < notes.length; i++) {
    const note = notes[i];
    const delta = Math.abs(note.start - target.start);
    if (note.start - target.start > tolerance) break;
    if (delta >= distance || !accept(note)) continue;
    best = note;
    distance = delta;
  }
  return best;
}

function endsAgree(left: SoundingNote, right: SoundingNote) {
  const shorter = Math.min(left.end - left.start, right.end - right.start);
  return Math.abs(left.end - right.end) <= Math.min(0.075, Math.max(0.035, shorter * 0.15));
}

function pairLateral(left: Lane, right: Lane, program: number) {
  const pairs: ConfirmedNote[] = [];
  for (const group of left.notes.values()) {
    for (const source of group) {
      const partner = nearest(right.notes, source, LATERAL_ONSET_SECONDS, (note) => endsAgree(source, note));
      if (!partner) continue;
      const reciprocal = nearest(left.notes, partner, LATERAL_ONSET_SECONDS, (note) => endsAgree(note, partner));
      if (reciprocal !== source) continue;
      pairs.push({
        note: source.note,
        program,
        start: (source.start + partner.start) / 2,
        end: (source.end + partner.end) / 2,
      });
    }
  }
  return pairs.sort((a, b) => a.start - b.start || a.note.midi - b.note.midi);
}

function supportsInstrument(events: readonly SoundingNote[], minimum: number) {
  const onsets = new Set(events.map((note) => Math.round(note.start * 20)));
  return onsets.size >= minimum && new Set(events.map((note) => note.note.midi)).size >= 3;
}

function consensus(left: Map<number, Lane>, right: Map<number, Lane>) {
  const combined = new Map<number, ConfirmedNote[]>();
  for (const [program, lane] of left) {
    const opposite = right.get(program);
    if (!opposite || lane.count < INSTRUMENT_NOTE_SUPPORT || opposite.count < INSTRUMENT_NOTE_SUPPORT) continue;
    const pairs = pairLateral(lane, opposite, program);
    if (
      pairs.length >= Math.max(lane.count, opposite.count) * 0.55 &&
      supportsInstrument(pairs, INSTRUMENT_NOTE_SUPPORT)
    ) {
      combined.set(program, pairs);
    }
  }
  return combined;
}

function nearbyInOriginal(primary: ByPitch, note: SoundingNote) {
  return nearest(primary, note, PRIMARY_ONSET_SECONDS);
}

function annotated(note: Note, evidence?: Evidence): Note {
  return evidence ? { ...note, audioEvidence: evidence } : note;
}

function recoveredNote(note: SoundingNote, clock: Clock): Note {
  const beat = tempoBeatAtSeconds(clock, 0, note.start);
  const end = tempoBeatAtSeconds(clock, 0, note.end);
  return annotated({ ...note.note, beat, duration: Math.max(0.00001, end - beat) }, 'recovered');
}

function localOriginalSupport(agreement: readonly ConfirmedNote[], note: ConfirmedNote) {
  const previous = agreement[lowerIndex(agreement, note.start) - 1];
  const next = agreement[lowerIndex(agreement, note.start)];
  if (!previous || !next) return false;
  return note.start - previous.start <= localSupportWindow && next.start - note.start <= localSupportWindow;
}

function annotateExisting(
  lane: Lane,
  primary: ByPitch,
  concordant: readonly ConfirmedNote[],
  challenges: ByPitch<ConfirmedNote>,
) {
  const concordance = indexNotes(concordant);
  const evidence = new Map<Note, Evidence>();
  const originalAgreement: ConfirmedNote[] = [];
  for (const note of concordant) {
    if (nearbyInOriginal(lane.notes, note)) originalAgreement.push(note);
  }
  for (const group of lane.notes.values()) {
    for (const source of group) {
      if (nearbyInOriginal(concordance, source)) evidence.set(source.note, 'reinforced');
      else if (
        nearest(
          challenges,
          source,
          LATERAL_ONSET_SECONDS,
          (entry) => entry.program !== lane.program && endsAgree(source, entry),
        )
      ) {
        evidence.set(source.note, 'contested');
      }
    }
  }
  const recovered = supportsInstrument(originalAgreement, INSTRUMENT_NOTE_SUPPORT)
    ? concordant.filter((note) => !nearbyInOriginal(primary, note) && localOriginalSupport(originalAgreement, note))
    : [];
  return { evidence, recovered };
}

function addIndependentInstrument(
  part: Part,
  names: Set<string>,
  noteEvidence: readonly ConfirmedNote[],
  score: Score,
): Part {
  let id = `audio-orchestra-${noteEvidence[0].program}`;
  while (names.has(id)) id += '-nieuw';
  names.add(id);
  return {
    id,
    name: instrumentName(part) ?? part.name,
    program: part.program,
    instrument: part.instrument,
    notes: noteEvidence.map((item) => recoveredNote(item, scoreTempoPoints(score))),
    chords: [],
  };
}

/** Preserve every primary note and lane. Stereo passes can annotate a primary
 * attack or recover a missing attack when their instrument and onset agree. */
export function refineOrchestra(primary: Score, left?: Score, right?: Score) {
  const mainLanes = primary.parts.map((part) => soundingLane(primary, part));
  const leftInstruments = uniqueInstruments(left?.parts.map((part) => soundingLane(left, part)) ?? []);
  const rightInstruments = uniqueInstruments(right?.parts.map((part) => soundingLane(right, part)) ?? []);
  const combined = consensus(leftInstruments, rightInstruments);
  const challenges = indexNotes([...combined.values()].flat());
  const original = indexNotes(mainLanes.flatMap((lane) => [...lane.notes.values()].flat()));
  const mainInstruments = uniqueInstruments(mainLanes);
  let reinforced = 0;
  let recovered = 0;
  let contested = 0;
  const parts: Part[] = [];
  for (const lane of mainLanes) {
    const { part, name, program } = lane;
    if (program === undefined || mainInstruments.get(program) !== lane) {
      parts.push(part);
      continue;
    }
    const result = annotateExisting(lane, original, combined.get(program) ?? [], challenges);
    const notes = part.notes.map((note) => {
      const evidence = result.evidence.get(note);
      if (evidence === 'reinforced') reinforced++;
      if (evidence === 'contested') contested++;
      return annotated(note, evidence);
    });
    const extra = result.recovered.map((note) => recoveredNote(note, lane.clock));
    recovered += extra.length;
    parts.push({
      ...part,
      name: name ?? part.name,
      notes: [...notes, ...extra].sort((a, b) => a.beat - b.beat || a.midi - b.midi),
    });
  }
  const existingPrograms = new Set(mainLanes.filter(({ part }) => !percussion(part)).map(({ part }) => part.program));
  const ids = new Set(parts.map(({ id }) => id));
  for (const [program, agreement] of combined) {
    if (existingPrograms.has(program) || parts.length >= 128) continue;
    const missing = agreement.filter((note) => !nearbyInOriginal(original, note));
    if (missing.length < 0.8 * agreement.length || !supportsInstrument(missing, INSTRUMENT_NOTE_SUPPORT)) continue;
    parts.push(addIndependentInstrument(leftInstruments.get(program)!.part, ids, missing, primary));
    recovered += missing.length;
  }
  return { parts, reinforced, recovered, contested };
}
