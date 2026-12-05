import type { Note, Part, Score } from './music-model.ts';
import { scoreTempoPoints, tempoBeatAtSeconds, tempoSeconds } from './tempo.ts';

type Role = 'drums' | 'bass' | 'guitar';

interface Attack {
  note: Note;
  seconds: number;
}

type AttacksByPitch = Map<number, Attack[]>;

const MAX_ONSET_DIFFERENCE = 0.045;
const MIN_SUPPORTED_ATTACKS = 8;
const ROLE_COVERAGE = 0.65;

function family(part: Part): Role | null {
  if (part.percussion === true || part.channel === 9 || part.instrument === 'drums') return 'drums';
  const { program } = part;
  if (typeof program !== 'number') return null;
  if (program >= 24 && program <= 31) return 'guitar';
  if (program >= 32 && program <= 39) return 'bass';
  return null;
}

function potentiallyGuitar(part: Part) {
  const name = part.name.toLowerCase();
  return /^(?:synth(?:esizer)? lead|overige instrumenten|other|onbekend|gedistorte gitaar mogelijk)$/u.test(name);
}

function soundingAttacks(score: Score, part: Part) {
  const clock = scoreTempoPoints({ tempo: score.tempo, tempoMap: part.tempoMap ?? score.tempoMap });
  return part.notes.map((note) => ({ note, seconds: tempoSeconds(clock, 0, note.beat) }));
}

function indexStem(score: Score | undefined, accept: (part: Part) => boolean): AttacksByPitch {
  const times: AttacksByPitch = new Map();
  if (!score) return times;
  for (const part of score.parts.filter(accept)) {
    for (const attack of soundingAttacks(score, part)) {
      const pitch = attack.note.midi;
      const list = times.get(pitch) ?? [];
      list.push(attack);
      times.set(pitch, list);
    }
  }
  for (const list of times.values()) list.sort((a, b) => a.seconds - b.seconds);
  return times;
}

function startOfWindow(times: Attack[], value: number) {
  let low = 0;
  let high = times.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (times[middle].seconds < value) low = middle + 1;
    else high = middle;
  }
  return low;
}

function nearest(attack: Attack, index: AttacksByPitch, taken: Set<Attack>) {
  const times = index.get(attack.note.midi) ?? [];
  let closest: Attack | undefined;
  let error = MAX_ONSET_DIFFERENCE;
  for (let i = startOfWindow(times, attack.seconds - MAX_ONSET_DIFFERENCE); i < times.length; i++) {
    const current = times[i];
    const delta = Math.abs(current.seconds - attack.seconds);
    if (current.seconds > attack.seconds + MAX_ONSET_DIFFERENCE) break;
    if (delta < error && !taken.has(current)) {
      closest = current;
      error = delta;
    }
  }
  return closest;
}

function sharedAttacks(attacks: Attack[], layer: AttacksByPitch) {
  const taken = new Set<Attack>();
  const shared: Attack[] = [];
  for (const attack of attacks) {
    const match = nearest(attack, layer, taken);
    if (!match) continue;
    taken.add(match);
    shared.push(attack);
  }
  return shared;
}

function supportsLane(shared: Attack[], all: Attack[], minimumCoverage = ROLE_COVERAGE) {
  const distinctOnsets = new Set(shared.map((attack) => Math.round(attack.seconds * 20)));
  return distinctOnsets.size >= MIN_SUPPORTED_ATTACKS && shared.length / all.length >= minimumCoverage;
}

const layerNames: Record<Role, string> = { drums: 'Drumlaag', bass: 'Baslaag', guitar: 'Gitaar' };

function annotateSupported(part: Part, shared: Attack[], role: Role) {
  const confirmed = new Set(shared.map(({ note }) => note));
  return {
    ...part,
    audioLayer: role,
    notes: part.notes.map((note) => (confirmed.has(note) ? { ...note, audioEvidence: 'reinforced' } : note)),
  };
}

function candidateGuitar(part: Part, attacks: Attack[], residual: AttacksByPitch, bass: AttacksByPitch) {
  const agreed = sharedAttacks(attacks, residual);
  const alsoBass = sharedAttacks(agreed, bass).length;
  if (!supportsLane(agreed, attacks, 0.74) || alsoBass > 0.18 * agreed.length) return part;
  return { ...part, name: `Gitaar mogelijk · ${part.name}`, audioCandidate: 'guitar' };
}

function specializedGuitar(
  primary: Score,
  part: Part,
  attacks: Attack[],
  other: Score | undefined,
  bass: AttacksByPitch,
) {
  if (!other) return undefined;
  const primaryIndex = indexStem({ ...primary, parts: [part] }, () => true);
  const alternatives = other.parts
    .filter((candidate) => family(candidate) === 'guitar')
    .flatMap((stem) => {
      const isolated = soundingAttacks(other, stem);
      const matched = sharedAttacks(isolated, primaryIndex);
      if (
        !supportsLane(matched, isolated, 0.7) ||
        !supportsLane(matched, attacks, 0.7) ||
        sharedAttacks(isolated, bass).length > 0.18 * matched.length
      )
        return [];
      return [{ stem, isolated, matched }];
    });
  if (alternatives.length !== 1) return undefined;
  const [{ stem, isolated, matched }] = alternatives;
  const confirmed = new Set(matched.map(({ note }) => note));
  const from = scoreTempoPoints({ tempo: other.tempo, tempoMap: stem.tempoMap ?? other.tempoMap });
  const to = scoreTempoPoints({ tempo: primary.tempo, tempoMap: part.tempoMap ?? primary.tempoMap });
  const notes = isolated.map(({ note, seconds }) => {
    const beat = tempoBeatAtSeconds(to, 0, seconds);
    const end = tempoBeatAtSeconds(to, 0, tempoSeconds(from, 0, note.beat + note.duration));
    return {
      ...note,
      beat,
      duration: Math.max(0.00001, end - beat),
      audioEvidence: confirmed.has(note) ? 'reinforced' : 'isolated',
    };
  });
  return {
    ...part,
    name: typeof stem.program === 'number' && stem.program >= 26 ? 'Elektrische gitaar' : 'Gitaar',
    instrument: 'guitar',
    program: stem.program,
    audioLayer: 'guitar',
    audioOriginalProgram: part.program,
    notes,
  };
}

/** Use specialized stems for evidence. A label in the mixed or residual stem
 * cannot silently change the instrument, remove attacks, or move them to other lanes. */
export function refineRock(primary: Score, variants: Record<string, Score | undefined>) {
  const other = variants.other ?? variants.guitar;
  const tracks: Record<Role, AttacksByPitch> = {
    drums: indexStem(variants.drums, (part) => family(part) === 'drums'),
    bass: indexStem(variants.bass, (part) => family(part) === 'bass'),
    guitar: indexStem(other, (part) => family(part) === 'guitar'),
  };
  const residual = indexStem(other, (part) => family(part) !== 'drums' && family(part) !== 'bass');
  const supported = new Set<Role>();
  const uniqueLead =
    primary.parts.filter((part) => family(part) === null && potentiallyGuitar(part)).length === 1 &&
    !primary.parts.some((part) => family(part) === 'guitar');
  let subtypeUncertain = false;
  const parts = primary.parts.map((part) => {
    const role = family(part);
    if (!role && !potentiallyGuitar(part)) return part;
    const attacks = soundingAttacks(primary, part);
    if (!role) {
      const electric = uniqueLead ? specializedGuitar(primary, part, attacks, other, tracks.bass) : undefined;
      if (!electric) return candidateGuitar(part, attacks, residual, tracks.bass);
      supported.add('guitar');
      subtypeUncertain = true;
      return electric;
    }
    const matches = sharedAttacks(attacks, tracks[role]);
    if (!supportsLane(matches, attacks)) return part;
    supported.add(role);
    return annotateSupported(part, matches, role);
  });
  const roles: Role[] = ['drums', 'bass', 'guitar'];
  const uncertain = roles
    .filter((role) => !supported.has(role))
    .map((role) => `${layerNames[role]} onvoldoende bevestigd`);
  if (subtypeUncertain) uncertain.push('De exacte klankvariant van de gitaar is onzeker');
  return {
    parts,
    isolated: roles.filter((role) => supported.has(role)),
    uncertain,
  };
}
