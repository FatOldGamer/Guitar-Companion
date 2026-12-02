import { rhythmSymbol } from './strumming.mjs';

export const chordChangesOnlyLabel = 'Akkoordnamen en grepen alleen bij wisselingen';

export const chordReminderLabels = [
  ['chordsOnEveryMeasure', 'Elke maat'],
  ['chordsOnEverySystem', 'Begin van elke regel'],
  ['chordsOnEveryPage', 'Begin van elke pagina'],
];

export function chordChangesOnlyEnabled(settings) {
  return settings.chordsOnChangeOnly !== false;
}

export function chordReminderScope(settings) {
  const enabled = chordChangesOnlyEnabled(settings);
  const measure = enabled && settings.chordsOnEveryMeasure === true;
  const system = enabled && (measure || settings.chordsOnEverySystem === true);
  const page = enabled && (system || settings.chordsOnEveryPage === true);
  return { measure, system, page };
}

/** Index printed onsets and the active harmony available for a repeated label. */
export function indexChordDisplay(measures, events, shown) {
  const printed = new Set(shown);
  const tolerance = 1e-6;
  let cursor = 0, active;
  return measures.map(({ start, length }) => {
    while (cursor < events.length && events[cursor].beat < start - tolerance) active = events[cursor++];
    const opening = events[cursor]?.beat < start + tolerance ? events[cursor] : null;
    const source = opening ?? active;
    const chords = [];
    while (cursor < events.length && events[cursor].beat < start + length - tolerance) {
      active = events[cursor++];
      if (printed.has(active)) chords.push(active);
    }
    const openingAlreadyShown = chords[0]?.beat < start + tolerance;
    const activeHarmony = source && !rhythmSymbol(source.symbol) &&
      (opening || source.duration == null || source.beat + source.duration > start + tolerance);
    const reminder = activeHarmony && !openingAlreadyShown ? { source, beat: opening?.beat ?? start, carried: !opening } : null;
    return { chords, reminder };
  });
}
