import { verifyAudioAnalysis, type AudioAnalysis } from './audio-analysis.ts';

export type DataRecord = Record<string, unknown>;

// Positions and durations are written quarter beats. MIDI pitches are sounding pitches.
export interface Note extends DataRecord {
  beat: number;
  duration: number;
  midi: number;
}

export interface Chord extends DataRecord {
  beat: number;
  symbol: string;
  printedSourceChange?: boolean;
}

export interface Measure extends DataRecord {
  start: number;
  length: number;
  numerator: number;
  denominator: number;
}

export type TempoTransition = 'step' | 'linear';

export interface TempoMark {
  beat: number;
  bpm: number;
  transition?: TempoTransition;
  beforeBpm?: number;
}

export interface Part extends DataRecord {
  id: string;
  name: string;
  notes: Note[];
  chords: Chord[];
  composed?: boolean;
  measures?: Measure[] | null;
  tempoMap?: TempoMark[];
  sourceId?: string;
  audioSourceIndex?: number;
  instrumentType?: string;
}

export interface Score extends DataRecord {
  title: string;
  tempo: number;
  measures: Measure[];
  parts: Part[];
  tempoMap?: TempoMark[] | null;
  warnings?: string[];
  audioAnalysis?: AudioAnalysis;
}

export interface SourceDocument extends DataRecord {
  name: string;
  base64: string;
  sha256?: string;
  mime?: string;
}

export interface PartState extends DataRecord {
  settings?: DataRecord;
  practice?: DataRecord;
}

export interface Project extends DataRecord {
  kind: 'guitarist-companion';
  version: 1;
  score: Score;
  partId: string;
  settings: DataRecord;
  practice?: DataRecord;
  partStates?: Record<string, PartState>;
  documents?: Record<string, SourceDocument>;
}

type Boundary = 'project' | 'import';
const meters = [1, 2, 4, 8, 16, 32, 64, 128];
const maxMeasures = 1_500;
const maxParts = 128;
const maxBeat = 50_000;

export function isDataRecord(value: unknown): value is DataRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function finite(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;
}

function integer(value: unknown, min: number, max: number): value is number {
  return finite(value, min, max) && Number.isInteger(value);
}

function text(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 1_000;
}

export function validateMeasureGridShape(values: unknown): asserts values is Measure[] {
  const error = 'De bron bevat een ongeldige maatindeling.';
  if (!Array.isArray(values) || !values.length || values.length > maxMeasures) throw new Error(error);
  let end = 0;
  for (const bar of values as unknown[]) {
    if (
      !isDataRecord(bar) ||
      !finite(bar.start, 0, maxBeat) ||
      !finite(bar.length, 0.01, 256) ||
      !integer(bar.numerator, 1, 64) ||
      !integer(bar.denominator, 1, 128) ||
      !meters.includes(bar.denominator) ||
      !validAuthoredRhythm(bar) ||
      Math.abs(bar.start - end) >= 1e-7
    ) {
      throw new Error(error);
    }
    end = bar.start + bar.length;
  }
}

function validAuthoredRhythm(bar: DataRecord): boolean {
  if (bar.rhythmDraft !== undefined && typeof bar.rhythmDraft !== 'boolean') return false;
  if (bar.rhythmDraftParts !== undefined && !arrayOf(bar.rhythmDraftParts, text)) return false;
  if (bar.rhythmRests === undefined) return true;
  return (
    Array.isArray(bar.rhythmRests) &&
    (bar.rhythmRests as unknown[]).every(
      (rest) =>
        isDataRecord(rest) &&
        finite(rest.offset, 0, 256) &&
        finite(rest.duration, 0.0000001, 256) &&
        (rest.partId === undefined || text(rest.partId)) &&
        (rest.staff === undefined || integer(rest.staff, 1, 8)) &&
        (rest.voice === undefined || (text(rest.voice) && (rest.voice as string).length <= 32)),
    )
  );
}

function validNote(value: unknown): value is Note {
  return (
    isDataRecord(value) &&
    finite(value.beat, 0, maxBeat) &&
    finite(value.duration, 0.00001, 5000) &&
    integer(value.midi, 0, 127)
  );
}

function validChord(value: unknown): value is Chord {
  return (
    isDataRecord(value) &&
    finite(value.beat, 0, maxBeat) &&
    text(value.symbol) &&
    (value.printedSourceChange === undefined || typeof value.printedSourceChange === 'boolean')
  );
}

function validTempoMark(value: unknown): value is TempoMark {
  return (
    isDataRecord(value) &&
    finite(value.beat, 0, maxBeat) &&
    finite(value.bpm, 15, 1000) &&
    (!Object.hasOwn(value, 'transition') || value.transition === 'step' || value.transition === 'linear') &&
    (!Object.hasOwn(value, 'beforeBpm') || (value.transition === 'linear' && finite(value.beforeBpm, 15, 1000)))
  );
}

function arrayOf<T>(value: unknown, test: (item: unknown) => item is T): value is T[] {
  if (!Array.isArray(value)) return false;
  for (const item of value as unknown[]) {
    if (!test(item)) return false;
  }
  return true;
}

function validInstrumentTypeId(value: unknown): boolean {
  return value === undefined || (typeof value === 'string' && /^[a-z0-9][a-z0-9:-]{0,80}$/.test(value));
}

function validatePartShape(input: unknown, ids: Set<string>, boundary: Boundary): asserts input is Part {
  if (
    !isDataRecord(input) ||
    !text(input.id) ||
    ids.has(input.id) ||
    !text(input.name) ||
    !Array.isArray(input.notes) ||
    !Array.isArray(input.chords)
  ) {
    throw new Error('De bron bevat een ongeldige partij.');
  }
  if (boundary === 'project' && (input.notes.length > 90_000 || input.chords.length > 25_000)) {
    throw new Error('De bron bevat een ongeldige partij.');
  }
  ids.add(input.id);
  if (!arrayOf(input.notes, validNote) || !arrayOf(input.chords, validChord)) {
    throw new Error('De bron bevat ongeldige noten of akkoorden.');
  }
  if (Object.hasOwn(input, 'composed') && typeof input.composed !== 'boolean') {
    throw new Error('De compositie bevat een ongeldige stem of stokrichting.');
  }
  if (input.sourceId !== undefined && !text(input.sourceId)) {
    throw new Error('De bronverwijzing van een partij ontbreekt.');
  }
  if (!validInstrumentTypeId(input.instrumentType)) {
    throw new Error('Het instrumenttype van de partij is ongeldig.');
  }
  if (input.measures != null) validateMeasureGridShape(input.measures);
  if (Object.hasOwn(input, 'tempoMap') && !arrayOf(input.tempoMap, validTempoMark)) {
    throw new Error('De tempogegevens van de partij zijn ongeldig.');
  }
}

function validateImportBudget(parts: Part[]): void {
  if (!parts.some((part) => part.notes.length || part.chords.length || part.composed === true)) {
    throw new Error('Er zijn geen leesbare noten of akkoorden gevonden.');
  }
  if (parts.reduce((sum, part) => sum + part.notes.length + part.chords.length, 0) > 50_000) {
    throw new Error('Gebruik maximaal 128 partijen en 50.000 noten of akkoorden per bestand.');
  }
}

function validateScoreMetadataShape(input: DataRecord): void {
  if (Object.hasOwn(input, 'warnings') && (!arrayOf(input.warnings, text) || input.warnings.length > 1000)) {
    throw new Error('De bron bevat ongeldige meldingen.');
  }
  if (input.tempoMap != null && (!arrayOf(input.tempoMap, validTempoMark) || input.tempoMap.length > 10_000)) {
    throw new Error('De bron bevat ongeldige tempogegevens.');
  }
}

/** Structural checks common to parsers and project files. Each may add its own musical checks. */
export function validateScoreShape(input: unknown, boundary: Boundary = 'project'): asserts input is Score {
  const unsupported = 'De bron bevat geen ondersteunde partituur.';
  if (
    !isDataRecord(input) ||
    !text(input.title) ||
    !finite(input.tempo, 15, 1000) ||
    !Array.isArray(input.measures) ||
    !Array.isArray(input.parts)
  ) {
    throw new Error(unsupported);
  }
  if (
    boundary === 'project' &&
    (!input.parts.length || !input.measures.length || input.measures.length > maxMeasures)
  ) {
    throw new Error(unsupported);
  }
  if (input.parts.length > maxParts) {
    throw new Error(
      boundary === 'import' ? 'Gebruik maximaal 128 partijen en 50.000 noten of akkoorden per bestand.' : unsupported,
    );
  }
  const ids = new Set<string>();
  const parts: Part[] = [];
  for (const part of input.parts as unknown[]) {
    validatePartShape(part, ids, boundary);
    parts.push(part);
  }
  if (boundary === 'import') validateImportBudget(parts);
  validateMeasureGridShape(input.measures);
  validateScoreMetadataShape(input);
  if (input.audioAnalysis !== undefined) verifyAudioAnalysis(input.audioAnalysis);
}

/** Producers keep source metadata and identities because both checks are non-mutating. */
export function validatedImportScore(input: unknown): Score {
  validateScoreShape(input, 'import');
  return input;
}
