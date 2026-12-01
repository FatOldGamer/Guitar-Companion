import { isDataRecord } from './music-model.ts';
import type { DataRecord, Part, PartState, Project, Score, SourceDocument } from './music-model.ts';

interface ProjectValidation {
  verifyScore: (score: unknown) => Score;
  settingsAreValid: (settings: DataRecord, measureCount: number) => boolean;
  practiceIsValid: (practice: DataRecord) => boolean;
}

function readOptional<T>(
  value: DataRecord,
  field: string,
  predicate: (input: unknown) => input is T,
  error: string,
): T | undefined {
  if (!Object.hasOwn(value, field)) return undefined;
  const input = value[field];
  if (!predicate(input)) throw new Error(error);
  return input;
}

function text(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 1_000;
}

function validDocument(value: unknown): value is SourceDocument {
  if (!isDataRecord(value) || !text(value.name) || typeof value.base64 !== 'string') return false;
  const bytes = value.base64;
  if (!bytes.length || bytes.length > 28 * 1024 * 1024 || bytes.length % 4 || !/^[A-Za-z0-9+/]*={0,2}$/.test(bytes))
    return false;
  const padding = bytes.endsWith('==') ? 2 : bytes.endsWith('=') ? 1 : 0;
  if ((bytes.length / 4) * 3 - padding > 20 * 1024 * 1024) return false;
  if (Object.hasOwn(value, 'sha256') && (typeof value.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(value.sha256)))
    return false;
  return !Object.hasOwn(value, 'mime') || text(value.mime);
}

function readDocuments(value: DataRecord): Record<string, SourceDocument> | undefined {
  const hasDocuments = Object.hasOwn(value, 'documents');
  if (!hasDocuments) return undefined;
  const documents = value.documents;
  if (!isDataRecord(documents) || Object.keys(documents).length > 128) {
    throw new Error('De bronverzameling is ongeldig.');
  }
  const entries = [];
  for (const [id, document] of Object.entries(documents)) {
    if (!id || id.length > 180 || !validDocument(document)) {
      throw new Error('Een opgeslagen bronbestand is ongeldig.');
    }
    entries.push([id, document] as const);
  }
  return Object.fromEntries(entries);
}

function validPartState(state: unknown, measureCount: number, validation: ProjectValidation): state is PartState {
  if (!isDataRecord(state)) return false;
  if (
    Object.hasOwn(state, 'settings') &&
    (!isDataRecord(state.settings) || !validation.settingsAreValid(state.settings, measureCount))
  )
    return false;
  return (
    !Object.hasOwn(state, 'practice') || (isDataRecord(state.practice) && validation.practiceIsValid(state.practice))
  );
}

function readPartStates(
  value: DataRecord,
  score: Score,
  validation: ProjectValidation,
): Record<string, PartState> | undefined {
  if (!Object.hasOwn(value, 'partStates')) return undefined;
  const error = 'De partijinstellingen zijn ongeldig.';
  const states = value.partStates;
  if (!isDataRecord(states) || Object.keys(states).length > 128) throw new Error(error);

  const entries = [];
  for (const [id, state] of Object.entries(states)) {
    const part = score.parts.find((part) => part.id === id);
    if (!part || !validPartState(state, (part.measures ?? score.measures).length, validation)) {
      throw new Error(error);
    }
    entries.push([id, state] as const);
  }
  return Object.fromEntries(entries);
}

function selectedPart(partId: unknown, parts: readonly Part[]): Part {
  const selected = parts.find((part) => part.id === partId);
  if (!selected || !(selected.notes.length || selected.chords.length || selected.composed === true)) {
    throw new Error('De gekozen partij ontbreekt in het project.');
  }
  return selected;
}

export function readProjectRecord(value: unknown, validation: ProjectValidation): Project {
  if (!isDataRecord(value) || value.kind !== 'guitarist-companion' || value.version !== 1) {
    throw new Error('Dit is geen ondersteund Guitarist Companion-project.');
  }
  const score = validation.verifyScore(value.score);
  const selected = selectedPart(value.partId, score.parts);
  const measureCount = (selected.measures ?? score.measures).length;
  const settings =
    readOptional(
      value,
      'settings',
      (input): input is DataRecord => isDataRecord(input) && validation.settingsAreValid(input, measureCount),
      'De projectinstellingen zijn ongeldig.',
    ) ?? {};
  const practice = readOptional(
    value,
    'practice',
    (input): input is DataRecord => isDataRecord(input) && validation.practiceIsValid(input),
    'De oefeninstellingen zijn ongeldig.',
  );
  const partStates = readPartStates(value, score, validation);
  const documents = readDocuments(value);
  for (const part of score.parts) {
    if (part.sourceId !== undefined && (!documents || !Object.hasOwn(documents, part.sourceId))) {
      throw new Error('De bronverwijzing van een partij ontbreekt.');
    }
  }
  return {
    ...value,
    kind: value.kind,
    version: value.version,
    score,
    partId: selected.id,
    settings,
    ...(practice === undefined ? {} : { practice }),
    ...(partStates === undefined ? {} : { partStates }),
    ...(documents === undefined ? {} : { documents }),
  };
}

export function readProjectBytes(bytes: ArrayBuffer | ArrayBufferView, validation: ProjectValidation): Project {
  let value: unknown;
  try {
    value = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new Error('Dit projectbestand kan niet worden gelezen.');
  }
  return readProjectRecord(value, validation);
}
