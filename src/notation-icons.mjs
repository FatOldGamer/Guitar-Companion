import {NOTE_DYNAMICS} from './note-expression.mjs';

// Drawings based on the notation-first preview, in a 24-unit tall viewport.
// Glyph outlines keep dynamics and techniques independent of system fonts.
const stroke = d => '<path d="' + d + '"/>';
const fill = d => '<path d="' + d + '" fill="currentColor" stroke="none"/>';
// Retain the same added weight after the glyphs' horizontal compression.
const dynamicPath = d => `<path d="${d}" fill="currentColor" stroke="currentColor" stroke-width=".65" vector-effect="non-scaling-stroke"/>`;
const dot = (x, y, radius=1.7) => '<circle cx="' + x + '" cy="' + y + '" r="' + radius + '" fill="currentColor" stroke="none"/>';
const head = (x, y) => '<ellipse cx="' + x + '" cy="' + y + '" rx="3.15" ry="2.25" transform="rotate(-22 ' + x + ' ' + y + ')" fill="currentColor" stroke="none"/>';
const transform = (d, transform) => '<g transform="' + transform + '">' + d + '</g>';
const note = head(8.2, 18.5) + stroke('M11 18V4');
const pitch = head(5.4, 17.9) + stroke('M8.3 17.6V4');
const eight = stroke('M8.2 11.6c-4.9 0-4.9-5.3 0-5.3s4.9 5.3 0 5.3-5.2 6 0 6 5.2-6 0-6Z');
const p = 'M5 8.5c2-1.2 4.1-1.5 5.5-1.4l-.5 2c1.7-1.5 3.1-2.1 4.8-2.1 3.3 0 4.8 2.4 4 5.7-.7 3.4-3 5.7-6.1 5.7-1.6 0-2.7-.5-3.3-1.4L8 22H4.4L7.1 10c.2-.9-.4-1.2-2-.5Zm5.6 7c.5.5 1 .8 1.8.8 1.5 0 2.5-1.3 3.1-3.8.4-1.9.4-3.5-1.1-3.5-.9 0-2 .6-2.9 1.5Z';
const f = 'M11 9H8l.4-1.6h2.9c1.1-4.1 3.1-6.5 6.5-6.5 1.7 0 2.8.6 2.8 1.9 0 .9-.6 1.6-1.7 1.6s-1.7-.6-1.6-1.6c-1.2.2-2 2-2.6 4.6h2.8L17.1 9h-2.7l-2.5 9.5c-1 3.7-3.2 5-6.2 5l-.2-1c1.5-.5 2.4-1.4 3-3.6Z';
const m = 'M2 9.4 6.4 8.1 6 10c1.25-1.35 2.35-2 3.65-2 1.5 0 2.35.75 2.5 2 1.5-1.4 2.65-2 3.95-2 2.05 0 2.75 1.4 2.25 3.3l-1.6 6.1h-3l1.55-6.1c.25-.9.1-1.35-.5-1.35-.6 0-1.25.55-2.2 1.65l-1.5 5.8H8l1.5-6.05c.2-.98.12-1.5-.45-1.5-.55 0-1.35.6-2.2 1.75l-1.5 5.8H2.3l1.65-6.55c.15-.7 0-.9-1.85-.45Z';
const dynamicGlyphs = {
  p: {width:8, outline:transform(dynamicPath(p),'translate(-2.288 0) scale(.52 1)')},
  f: {width:8, outline:transform(dynamicPath(f),'translate(-2.75 .7) scale(.5 .94)')},
  m: {width:10, outline:transform(dynamicPath(m),'translate(-1.1 .65) scale(.55 1)')},
  s: {width:7.3, outline:dynamicPath('M.3 14.5h1.3c-.1 1.7.7 2.4 1.8 2.4.9 0 1.5-.5 1.5-1.2 0-.6-.5-1-1.4-1.6-1.3-.9-2-1.7-1.7-3.1.3-1.8 1.9-3.1 3.9-3.1.9 0 1.5.2 2 .6l-.6 2.5H6c0-1.2-.3-1.8-1.1-1.8-.8 0-1.3.5-1.3 1.2 0 .6.6 1 1.5 1.7 1.2.8 1.8 1.6 1.6 3-.3 1.8-2 3.1-4.1 3.1-1.2 0-2.1-.4-2.6-.9Z')},
  r: {width:7.1, outline:dynamicPath('M.7 9.1 4.2 8l-.4 2.4C5 8.7 5.8 8 6.6 8c.7 0 1.1.5 1.1 1.3 0 .9-.6 1.5-1.3 1.5-.5 0-.9-.3-1.1-.7-.5.3-1.1 1.1-1.6 2.3L2.3 18H0l1.7-7.5c.2-.8-.1-1-1.2-.5Z')},
  z: {width:7.8, outline:dynamicPath('M1.7 8.1h6.1l-.2 1.2-5 7.3H4c1.1 0 1.6-.6 2.2-2h1L6.5 18H0l.2-1.2 5-7.3h-1c-1.2 0-1.8.6-2.3 1.8H.8Z')},
};

function drawDynamic(value) {
  const width = Math.max(24, value.length * 8 + 8);
  const glyphs = Array.from(value, letter => dynamicGlyphs[letter]);
  const spacing = 1.6;
  const contentWidth = glyphs.reduce((sum, glyph) => sum + glyph.width, 0) + spacing * (glyphs.length - 1);
  let x = (width - contentWidth) / 2;
  const drawing = glyphs.map(glyph => {
    const outline = transform(glyph.outline, `translate(${x.toFixed(2)} 0)`);
    x += glyph.width + spacing;
    return outline;
  }).join('');
  return {width, drawing};
}

const dynamicIcons = Object.fromEntries(NOTE_DYNAMICS.map(value => [`nt-dyn-${value}`, drawDynamic(value)]));

export function notationIconWidth(name) {
  return dynamicIcons[name]?.width ?? 24;
}
const three = stroke('M9.3 11.5c.3-1.3 1.3-2.1 2.7-2.1 1.7 0 2.7 1 2.7 2.3 0 1.2-.8 2.2-2 2.4 1.4.2 2.3 1.1 2.3 2.5 0 1.7-1.3 2.8-3 2.8-1.6 0-2.7-.9-3-2.4');
const trill = fill('M6.4 3.5h2.3l-.9 3.2H10l-.35 1.4H7.4l-1.2 4.2c-.2.7.1 1 .55 1 .55 0 1-.2 1.65-.7l.5 1c-1 .9-2.15 1.25-3.35 1.25-1.65 0-2.25-.8-1.8-2.55l1.2-4.2H3.5l.35-1.4H5.4Z M11.4 7.5l4.2-.8-.35 1.8c.85-1.15 1.85-1.9 2.95-1.9.9 0 1.4.5 1.4 1.2 0 .8-.55 1.4-1.35 1.4-.7 0-1.1-.4-1.2-1.05-.85.2-1.65 1.05-2.2 2.45l-1.15 4H11.2l1.5-5.8Z') + stroke('M3 19q1.5-2.9 3 0t3 0 3 0 3 0 3 0 3 0');
const removeMark = stroke('m15.7 16 5.5 5.5m0-5.5-5.5 5.5');

export const NOTATION_ICON_PATHS = Object.freeze({
  'nt-semitone-up': pitch + stroke('M17 20V5m-4.2 4.2L17 5l4.2 4.2'),
  'nt-semitone-down': pitch + stroke('M17 4v15m-4.2-4.2L17 19l4.2-4.2'),
  'nt-octave-up': eight + stroke('M17.5 21V4.5m-4.3 4.3 4.3-4.3 4.3 4.3'),
  'nt-octave-down': eight + stroke('M17.5 3v16.5m-4.3-4.3 4.3 4.3 4.3-4.3'),
  'nt-step-up': stroke('M2.5 20h5v-5h5v-5h5V4.5m-3 3 3-3 3 3'),
  'nt-step-down': stroke('M2.5 4h5v5h5v5h5v5.5m-3-3 3 3 3-3'),
  'nt-sharp': stroke('M9 2.8v18.4M15 2.8v18.4M4.6 9.2l15-3.2M4.6 16l15-3.2'),
  'nt-flat': stroke('M9 2.5v19c6.7-1.7 9.4-6.1 5.8-8.6-1.3-.9-3.6-.7-5.8 1'),
  'nt-spelling-swap': stroke('M3.3 11a8.6 8.6 0 0 1 15-5l1.5 1.5M20 2.5v5.2h-5.2M20.7 13a8.6 8.6 0 0 1-15 5l-1.5-1.5M4 21.5v-5.2h5.2'),
  'nt-transpose': pitch + stroke('M17 20V4m-4.2 4.2L17 4l4.2 4.2m-8.4 7.6L17 20l4.2-4.2'),

  'nt-whole': '<path d="M12 6.7c4.8 0 8.2 2.3 8.2 5.3s-3.4 5.3-8.2 5.3c-4.9 0-8.2-2.3-8.2-5.3s3.3-5.3 8.2-5.3Zm-.6 2c-2 .3-2.8 1.7-2.5 3.5.3 1.9 1.6 3.3 3.7 3.1 2-.3 2.8-1.8 2.5-3.6-.3-1.9-1.6-3.2-3.7-3Z" fill="currentColor" fill-rule="evenodd" stroke="none"/>',
  'nt-half': '<ellipse cx="9.2" cy="18.2" rx="3.5" ry="2.25" transform="rotate(-22 9.2 18.2)"/>' + stroke('M12.5 17.2V3.5'),
  'nt-quarter': note,
  'nt-eighth': note + stroke('M11 4c1.6 4.3 6.1 3.7 6.5 9.7'),
  'nt-sixteenth': note + stroke('M11 4c1.6 4.3 6.1 3.7 6.5 9.7M11 8.8c1.6 4.3 6.1 3.7 6.5 9.7'),
  'nt-dot': note + dot(18.5, 18),
  'nt-triplet': stroke('M2.7 9.6V5.8h18.6v3.8') + three,

  'nt-tie': head(6, 12.7) + head(18, 12.7) + stroke('M8.7 12.6V3.3m12 9.3V3.3M5.2 17c3.5 5.8 10.1 5.8 13.6 0'),
  'nt-slur': head(5.5, 17.8) + head(18.5, 12.9) + stroke('M3.6 12.6c1.6-7.3 9-11 15-5.7'),
  'nt-staccato': note + dot(6.8, 7.5),
  'nt-accent': head(12, 19.2) + stroke('m4.5 4.7 15 3.9-15 3.9'),
  'nt-tenuto': head(12, 18.3) + stroke('M6.2 6.8h11.6'),
  'nt-fermata': stroke('M2.8 16a9.2 9.2 0 0 1 18.4 0') + dot(12, 14),
  'nt-trill': trill,

  ...Object.fromEntries(Object.entries(dynamicIcons).map(([name, icon]) => [name, icon.drawing])),
  'nt-crescendo': stroke('M3 12 20.5 6M3 12l17.5 6'),
  'nt-decrescendo': stroke('M21 12 3.5 6M21 12 3.5 18'),

  'nt-hammer-on': stroke('M3.8 12.4c3-7.5 13.4-7.5 16.4 0m-10.5 2v5.7m4.6-5.7v5.7m-4.6-2.85h4.6'),
  'nt-slide': stroke('m5 17.7 14-11.4') + dot(4.8, 17.8, 1.8) + dot(19.1, 6.1, 1.8),
  'nt-bend': stroke('M4 21C4 11.8 7.2 7.9 18.8 7.9m-4.7-4.3 4.7 4.3-4.6 4.4'),
  'nt-vibrato': stroke('M2.5 13c1.8-6.7 3.2-6.7 4.8 0s3.2 6.7 4.7 0 3.3-6.7 4.8 0 3.2 6.7 4.7 0'),
  'nt-palm-mute': stroke('M4.4 13V6h2.3a1.8 1.8 0 1 1 0 3.6H4.4m8.1 3.4V6l2.5 3.5L17.5 6v7') + dot(10.6, 12.8, .8) + dot(20, 12.8, .8) + '<path d="M3.7 18.1h16.6" stroke-dasharray="2.3 2.3"/>',
  'nt-harmonic': stroke('M12 2.6 20.1 12 12 21.4 3.9 12Z'),

  'nt-add-note': head(6.6, 18.4) + stroke('M9.4 18V4m8.1 0v7.5m-3.75-3.75h7.5'),
  'nt-rest': stroke('m8 3 7 7-5 5q6-1 6 3.2 0 2.4-2.2 3.2l-1.6-2q-1.7-.7-3.5.8'),
  'nt-copy': stroke('M9 8V5a1.8 1.8 0 0 0-1.8-1.8H3.8A1.8 1.8 0 0 0 2 5v10a1.8 1.8 0 0 0 1.8 1.8H8M10.5 8h9.7a1.8 1.8 0 0 1 1.8 1.8v9.4A1.8 1.8 0 0 1 20.2 21H10a1.8 1.8 0 0 1-1.8-1.8V9.8A1.8 1.8 0 0 1 10 8Z'),
  'nt-delete': stroke('M3 6.1h18M9 6.1V3h6v3.1M5.3 6.1l1 14.7h11.4l1-14.7M10 10v7m4-7v7'),
  'nt-undo': stroke('m8 4.3-5.2 5.2L8 14.7M3.4 9.5H14a6.1 6.1 0 1 1 0 12.2h-2.2'),
  'nt-more': dot(5, 12) + dot(12, 12) + dot(19, 12),

  // Distinct silhouettes and marks for other easily confused operations.
  'nt-dynamics-menu': transform(fill(f),'translate(-2.2 1.5) scale(.8)') + stroke('M14 5h7m-7 7h7m-7 7h7') + dot(16, 5, 1.5) + dot(19, 12, 1.5) + dot(16, 19, 1.5),
  'nt-entry-cursor': '<path d="M2.2 5.6h17M2.2 10h13M2.2 14.4h9.7M2.2 18.8h8.1" stroke-width="1.3"/>' + stroke('m13 8.1 1.8 12.3 2.5-4 4.5-1.2Z'),
  'nt-undot': note + stroke('m15.7 15.5 5 5m0-5-5 5'),
  'nt-split': head(4.1, 13.3) + head(19.2, 13.3) + stroke('M6.6 13V5m15 8V5M5 17c3.4 5.4 10.6 5.4 14 0') + '<path d="M12 2v13" stroke-dasharray="2.4 2"/>',
  'nt-select-all-notes': '<rect x="2.5" y="2.5" width="19" height="19" rx="2.3" stroke-dasharray="2.5 2"/>' + head(8.4, 16.3) + head(14.1, 13.4) + stroke('M11.2 15.3V8.9l5.6-1.5v5'),
  'nt-clear-dynamics': transform(fill(f),'translate(.2 2.5) scale(.71)') + removeMark,
  'nt-clear-ornaments': transform(trill,'translate(-.3 .8) scale(.82)') + removeMark,
  'nt-clear-articulations': head(7.5, 16.7) + stroke('m2.8 4 10 3.2-10 3.2') + removeMark,
  'nt-text-edit': stroke('M2.8 3.8h11m-5.5 0v15m-4 0h8M14 16.5l5-5 2.8 2.8-5 5-4 1Z'),
  'nt-arrange-chords': '<rect x="2.5" y="6" width="12" height="14.8" rx="1.5"/>' + stroke('M5.5 10.1h6m-6 4.1h3.5M7.1 3h12.6v8.4m-6.2 6.5 5.6-5.6 2.4 2.4-5.6 5.6-3.1.7Z'),
  'nt-suggest-progression': '<rect x="2.5" y="8.5" width="6.5" height="8" rx="1.2"/>' + stroke('M9.3 12.5h2.5M12 12.5l4.8-6.4m-4.8 6.4 4.8 6.4m-1-15h4.8v4.8m-4.8 7.1h4.8v4.8'),
  'nt-chord-inversions': dot(6,5,1.8) + dot(6,12,1.8) + dot(6,19,1.8) + stroke('M11 5h4q4.4 0 4.4 4.4v4l-3.8-3.1M19.4 13.4l2.2-4M13 18.5h8'),
  'nt-scale-cycle': dot(5.2,17,1.8) + dot(11.9,11.4,1.8) + dot(18.9,5.9,1.8) + stroke('M2.8 12c.5-5.2 4.1-9 9.2-9m-3 3.3L12 3 8.6 1.8m12.2 9c-.5 5.8-4.2 9.8-9.2 9.8m3-3.2-3 3.2 3.5 1.7'),
  'nt-scale-compare': stroke('M2.5 13h3.5V9h3.8V5h3.5m-10.8 16h3.5v-2.7h3.8v-4h3.5v-3.6h3.7M20.5 5.8v14m-2.3-7h4.6'),
  'nt-turnaround': head(4.4,16) + head(17.2,11) + stroke('M7.1 15.9V8m12.9 2.8V4m1.3 12.1c-2.6 5.8-8.8 6.7-12.5 2.2m4.2.7-4.2-.7.4 4.2'),
  'nt-save-as': stroke('M3 3h12.4l4 4.1V12M3 3v18h9.5M6.5 3v6h9.3V3m-9 17.5v-7.9h6.6M17.9 12v9.5m-4.75-4.75h9.5'),
  'nt-export-xml': stroke('M4 3h11.5l4.5 4.5v13.6H4ZM15.5 3v4.5H20m-10 3L6.7 14l3.3 3.4m4-6.9 3.3 3.5-3.3 3.4'),
});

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
