export const chordChangesOnlyLabel = 'Akkoordnamen en grepen alleen bij wisselingen';

export function chordChangesOnlyEnabled(settings) {
  return settings.chordsOnChangeOnly !== false;
}
