export interface AudioSourceEvent {
  onsetSeconds: number;
  offsetSeconds: number;
  pitch: number;
  velocity: number;
}

interface AudioSourceTrack {
  name: string;
  program: number;
  isDrum: boolean;
  events: AudioSourceEvent[];
}

const roles = ['mix', 'drums', 'bass', 'other', 'left', 'right'] as const;
type AudioPassRole = (typeof roles)[number];

interface AudioPass {
  role: AudioPassRole;
  tracks: AudioSourceTrack[];
}

interface AudioSourceAnalysis {
  name: string;
  durationSeconds: number;
  passes: AudioPass[];
}

export interface AudioAnalysis {
  version: 1;
  sources: AudioSourceAnalysis[];
}

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function positive(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

function midiValue(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 127;
}

function passRole(value: unknown): value is AudioPassRole {
  return roles.some((role) => role === value);
}

const corruptAudioAnalysis = () => new Error('De ruwe audioherkenning bevat ongeldige brongegevens.');

function validTrackMetadata(track: unknown): track is Record<string, unknown> & Omit<AudioSourceTrack, 'events'> {
  return (
    record(track) && typeof track.name === 'string' && typeof track.isDrum === 'boolean' && midiValue(track.program)
  );
}

function validSourceEvent(event: unknown, durationSeconds: number): event is AudioSourceEvent {
  if (!record(event)) return false;
  const { onsetSeconds, offsetSeconds, pitch, velocity } = event;
  // Recognizers can carry a final ringing note just past the physical clip end.
  return (
    typeof onsetSeconds === 'number' &&
    onsetSeconds >= 0 &&
    typeof offsetSeconds === 'number' &&
    offsetSeconds >= onsetSeconds &&
    offsetSeconds <= durationSeconds + 2 &&
    midiValue(pitch) &&
    midiValue(velocity)
  );
}

function trackFromNative(raw: unknown, durationSeconds: number): AudioSourceTrack {
  if (!validTrackMetadata(raw) || !Array.isArray(raw.notes)) throw corruptAudioAnalysis();
  const events = raw.notes.map((note: unknown) => {
    if (!record(note)) throw corruptAudioAnalysis();
    const event = { onsetSeconds: note.onset, offsetSeconds: note.offset, pitch: note.pitch, velocity: note.velocity };
    if (!validSourceEvent(event, durationSeconds)) throw corruptAudioAnalysis();
    return event;
  });
  return { name: raw.name, program: raw.program, isDrum: raw.isDrum, events };
}

function passFromNative(role: AudioPassRole, raw: unknown, durationSeconds: number): AudioPass {
  if (!Array.isArray(raw)) throw corruptAudioAnalysis();
  return { role, tracks: raw.map((track) => trackFromNative(track, durationSeconds)) };
}

export function audioAnalysisFromRecognition(name: string, result: unknown): AudioAnalysis | undefined {
  // Older import adapters only provide a MIDI file.
  if (!record(result) || result.rawTracks === undefined) return undefined;
  const durationSeconds = result.durationSeconds;
  if (!positive(durationSeconds)) throw corruptAudioAnalysis();
  const passes = [passFromNative('mix', result.rawTracks, durationSeconds)];
  if (Array.isArray(result.variants)) {
    for (const variant of result.variants as unknown[]) {
      if (!record(variant) || !passRole(variant.role)) throw corruptAudioAnalysis();
      passes.push(passFromNative(variant.role, variant.rawTracks, durationSeconds));
    }
  }
  return { version: 1, sources: [{ name, durationSeconds, passes }] };
}

function validStoredTrack(track: unknown, durationSeconds: number): boolean {
  return (
    validTrackMetadata(track) &&
    Array.isArray(track.events) &&
    track.events.every((event: unknown) => validSourceEvent(event, durationSeconds))
  );
}

function validStoredSource(source: unknown): boolean {
  if (
    !record(source) ||
    typeof source.name !== 'string' ||
    !source.name ||
    !positive(source.durationSeconds) ||
    !Array.isArray(source.passes) ||
    !source.passes.length
  )
    return false;
  const durationSeconds = source.durationSeconds;
  const used = new Set<AudioPassRole>();
  for (const pass of source.passes as unknown[]) {
    if (!record(pass) || !passRole(pass.role) || used.has(pass.role) || !Array.isArray(pass.tracks)) return false;
    if (!pass.tracks.every((track: unknown) => validStoredTrack(track, durationSeconds))) return false;
    used.add(pass.role);
  }
  return used.has('mix');
}

export function verifyAudioAnalysis(value: unknown): asserts value is AudioAnalysis {
  if (
    !record(value) ||
    value.version !== 1 ||
    !Array.isArray(value.sources) ||
    value.sources.length === 0 ||
    !value.sources.every(validStoredSource)
  )
    throw corruptAudioAnalysis();
}
