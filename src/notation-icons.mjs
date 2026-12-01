import { NOTE_DYNAMICS } from './note-expression.mjs';
import { iconWidth } from './ui-icons.mjs';

export const notationIconWidth = iconWidth;

const byTool = Object.freeze({
  'semitone-up': 'nt-semitone-up',
  'semitone-down': 'nt-semitone-down',
  'octave-up': 'nt-octave-up',
  'octave-down': 'nt-octave-down',
  'diatonic-up': 'nt-step-up',
  'diatonic-down': 'nt-step-down',
  'sharp-spelling': 'nt-sharp',
  'flat-spelling': 'nt-flat',
  'cycle-spelling': 'nt-spelling-swap',
  'transpose-custom': 'nt-transpose',
  whole: 'nt-whole',
  half: 'nt-half',
  quarter: 'nt-quarter',
  eighth: 'nt-eighth',
  sixteenth: 'nt-sixteenth',
  dot: 'nt-dot',
  triplet: 'nt-triplet',
  tie: 'nt-tie',
  slur: 'nt-slur',
  'articulation-staccato': 'nt-staccato',
  'articulation-accent': 'nt-accent',
  'articulation-tenuto': 'nt-tenuto',
  'articulation-fermata': 'nt-fermata',
  'ornament-trill': 'nt-trill',
  dynamic: 'nt-dynamics-menu',
  ...Object.fromEntries(NOTE_DYNAMICS.map(value => [`dynamic-${value}`, `nt-dyn-${value}`])),
  crescendo: 'nt-crescendo',
  diminuendo: 'nt-decrescendo',
  'hammer-on': 'nt-hammer-on',
  'shift-slide': 'nt-slide',
  bend: 'nt-bend',
  vibrato: 'nt-vibrato',
  'palm-mute': 'nt-palm-mute',
  'natural-harmonic': 'nt-harmonic',
  'insert-note': 'nt-add-note',
  'delete-notes': 'nt-rest',
  'duplicate-notes': 'nt-copy',
  undot: 'nt-undot',
  'split-notes': 'nt-split',
  'select-all': 'nt-select-all-notes',
  'dynamic-clear': 'nt-clear-dynamics',
  'ornament-clear': 'nt-clear-ornaments',
  'articulation-clear': 'nt-clear-articulations',
  'harmony-tool:custom-scale': 'nt-scale-cycle',
  'harmony-tool:parallel': 'nt-scale-compare',
  'harmony-tool:turnaround': 'nt-turnaround',
});

export function notationIconFor(tool, fallback) {
  return Object.hasOwn(byTool, tool) ? byTool[tool] : fallback;
}
