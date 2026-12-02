import { chordChangesOnlyEnabled, chordChangesOnlyLabel, chordReminderLabels } from '../chord-display.mjs';

export function chordDisplayOptions(settings, check) {
  const changesOnly = chordChangesOnlyEnabled(settings);
  const everyMeasure = settings.chordsOnEveryMeasure === true;
  return `<section class="chord-display-options" aria-label="Akkoorden op het blad">
    ${check(chordChangesOnlyLabel, 'chordsOnChangeOnly', changesOnly)}
    <fieldset><legend>Akkoord toch tonen bij</legend>
      ${chordReminderLabels
        .map(([name, label], index) => {
          const inherited = index > 0 && everyMeasure;
          return check(label, name, inherited || settings[name] === true, !changesOnly || inherited);
        })
        .join('')}
    </fieldset>
    ${changesOnly ? '' : '<p class="chord-display-help">Niet nodig: alle akkoorden worden getoond.</p>'}
  </section>`;
}
