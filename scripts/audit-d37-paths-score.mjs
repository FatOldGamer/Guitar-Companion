import { classify } from './audit-d37-paths-shapes.mjs';

const heads = new Set(['head', 'half', 'whole']);
const rests = new Map([['restWhole', 4], ['restHalf', 2], ['restQuarter', 1], ['rest8', .5], ['rest16', .25], ['rest32', .125]]);
const alterations = new Map([['flat', -1], ['sharp', 1], ['natural', 0], ['doubleSharp', 2], ['doubleFlat', -2]]);
const pitches = [0, 2, 4, 5, 7, 9, 11];

function closeGroups(items, key, tolerance) {
  const groups = [];
  for (const item of [...items].sort((a, b) => key(a)-key(b))) {
    const last = groups.at(-1);
    if (!last || key(item)-key(last[0]) > tolerance) groups.push([item]);
    else last.push(item);
  }
  return groups;
}

function readStaves(contours, pageWidth) {
  const horizontal = contours.filter(({ width, height }) => height < .45 && width > pageWidth*.32);
  const lines = closeGroups(horizontal, (row) => row.y, .37).map((group) => group.sort((a, b) => b.width-a.width)[0]);
  const staffs = [];
  for (let i = 0; i+4 < lines.length; i++) {
    const five = lines.slice(i, i+5), top = five[0].y, bottom = five[4].y, gap = (bottom-top)/4;
    const left = Math.max(...five.map((p) => p.x0)), right = Math.min(...five.map((p) => p.x1));
    if (gap < 2 || gap > 12 || right-left < pageWidth*.32) continue;
    if (five.some((row, index) => Math.abs(row.y-top-index*gap) > .12*gap)) continue;
    staffs.push({ left, right, gap, top, bottom });
    i += 4;
  }
  return staffs;
}

function likelyCategory(label, path, staff) {
  const { gap } = staff, w = path.width/gap, h = path.height/gap;
  if (heads.has(label)) return w > .7 && w < 1.94 && h > .66 && h < 1.45;
  if (label === 'dot') return w < .76 && h < .76;
  if (['G', 'F', 'C'].includes(label)) return w > .9 && h > 2.2 && path.x0 < staff.left+6*gap;
  if (label.startsWith('meter')) return h > 1.35 && h < 2.75 && w > .55 && w < 2.8;
  if (alterations.has(label)) return w > .45 && w < 2.4 && h > 1.3 && h < 4.3;
  if (label.startsWith('flag')) return w > .43 && w < 3 && h > 2 && h < 6.5;
  return h > .36 && h < 4 && w > .6 && w < 2.8;
}

function classifyForStaff(contours, staff, shapes) {
  const { left, right, gap, top, bottom } = staff;
  const fitted = [];
  for (const shape of contours) {
    if (!shape.fill || shape.x0 < left-gap || shape.x1 > right+gap || shape.y < top-2.7*gap || shape.y > bottom+2.7*gap) continue;
    if (shape.width < gap*.28 || shape.width > 5*gap || shape.height < gap*.27 || shape.height > 11*gap) continue;
    const possibles = shapes.filter((model) => likelyCategory(model.label, shape, staff));
    const [best, alternative] = classify(shape, possibles);
    if (!best || best.distance > .35 || alternative && alternative.distance-best.distance < .016) continue;
    fitted.push({ ...shape, ...best });
  }
  return fitted.sort((a, b) => a.x-b.x);
}

function recoverContextGlyphs(glyphs, contours, staff, shapes) {
  const { top, bottom, left, right, gap } = staff;
  const fitted = [...glyphs];
  const notes = glyphs.filter((item) => heads.has(item.label));
  for (const note of notes) {
    const subpaths = note.commands.filter(({ type }) => type === 0).length;
    if (subpaths === 2 && note.label === 'head') note.label = note.width > gap*1.72 ? 'whole' : 'half';
  }
  const first = notes[0];
  if (!first) return fitted;
  const solid = contours.filter((item) => item.fill && item.x0 >= left-gap*.4 && item.x1 <= right+gap*.1 &&
    item.y >= top-gap*1.4 && item.y <= bottom+gap*1.3 && !fitted.some((g) => g.commands === item.commands));
  const initial = solid.filter((item) => item.x0 < Math.min(first.x0, left+gap*3) && item.height > gap*4);
  const clef = fitted.find((item) => ['G', 'F', 'C'].includes(item.label));
  if (!clef && initial[0]) {
    const [best] = classify(initial[0], shapes.filter((model) => ['G', 'F', 'C'].includes(model.label)));
    if (best?.distance < .82) fitted.push({ ...initial[0], ...best });
  }
  const endSignature = solid.filter((item) => item.x0 > notes.at(-1).x1+gap*1.5 && right-item.x0 < gap*6.4 && item.height > gap*3.1 && item.width < gap*1.25);
  const courtesy = endSignature.length > 1 && endSignature.every((item, index) => !index || Math.abs(item.x-endSignature[index-1].x) < gap*1.65);
  const positions = notes.map((note) => ({ note, stem: findStem(note, contours, gap) }));
  for (const shape of solid.filter((item) => !initial.includes(item))) {
    const nextNote = notes.find((item) => item.x0 >= shape.x1-gap*.08);
    const midline = Math.abs(shape.y-(top+bottom)/2);
    const afterClef = shape.x0 < first.x0 && shape.x0 > (clef?.x1 ?? initial[0]?.x1 ?? left)+gap*.25;
    const supported = shape.width <= gap*1.9 && shape.width >= gap*.6;
    if (!supported) continue;
    const flag = positions.find(({ stem }) => stem && Math.abs(shape.x0-stem.path.x) < gap*.33 &&
      Math.abs((stem.up ? shape.y0 : shape.y1)-stem.tip) < gap*.55 && shape.height > gap*2.35);
    const accidental = shape.height > gap*2.52 && (afterClef || courtesy && endSignature.includes(shape) || nextNote && nextNote.x0-shape.x1 < gap*1.25);
    const meter = afterClef && shape.height > gap*1.7 && shape.height < gap*2.55 && midline > gap*.7;
    const rest = midline < gap*.63 && shape.height > gap*.32 && shape.height <= gap*3.85 &&
      !notes.some((note) => Math.abs(note.x-shape.x) < gap*.62);
    const allowed = flag ? (label) => label.startsWith('flag') && label.endsWith(flag.stem.up ? 'up' : 'down') :
      accidental ? (label) => alterations.has(label) : meter ? (label) => label.startsWith('meter') :
        rest ? (label) => rests.has(label) : null;
    if (!allowed) continue;
    const [best] = classify(shape, shapes.filter((model) => allowed(model.label)));
    if (best?.distance < .81) fitted.push({ ...shape, ...best });
  }
  const knownRests = fitted.filter((item) => rests.has(item.label));
  for (const shape of solid.filter((item) => item.y > top && item.y < bottom && !fitted.some((g) => g.commands === item.commands))) {
    const same = knownRests.find((unit) => sameContour(unit, shape, gap*.045));
    if (same) fitted.push({ ...shape, label: same.label, distance: same.distance, font: same.font });
  }
  return fitted.sort((a, b) => a.x-b.x);
}

function sameContour(first, second, tolerance) {
  return Math.abs(first.width-second.width) <= tolerance && Math.abs(first.height-second.height) <= tolerance &&
    first.commands.length === second.commands.length && first.commands.every((command, i) => {
      const other = second.commands[i];
      return command.type === other.type && command.vertices.every(([x, y], j) =>
        Math.abs(x-first.x0-other.vertices[j][0]+second.x0) <= tolerance &&
        Math.abs(y-first.y0-other.vertices[j][1]+second.y0) <= tolerance);
    });
}

function measureEdges(contours, headsFound, staff) {
  const { left, right, gap, top, bottom } = staff;
  const lines = contours.filter(({ width, x, y0, y1 }) => width < .24*gap && x > left+.5*gap && x <= right+.5*gap &&
    Math.abs(y0-top) < .15*gap && Math.abs(y1-bottom) < .15*gap &&
    !headsFound.some((head) => Math.abs(head.x0-x) < .15*gap || Math.abs(head.x1-x) < .15*gap));
  const candidates = closeGroups(lines, ({ x }) => x, gap*1.25).map((group) => group.at(-1).x);
  if (!candidates.length || right-candidates.at(-1) > gap*.7) candidates.push(right);
  return [left, ...candidates];
}

function staffHeader(symbols, staff, previous, useContext) {
  const { left, top, bottom, gap } = staff;
  const clef = symbols.find((item) => ['G', 'F', 'C'].includes(item.label));
  const first = symbols.find((item) => heads.has(item.label) || rests.has(item.label) && item.y >= top-gap && item.y <= bottom+gap);
  const header = symbols.filter((item) => item.x0 > (clef?.x1 ?? left) && item.x < (first?.x0 ?? left+9*gap) && item.x < left+13*gap);
  const accidental = header.filter(({ label }) => alterations.has(label));
  const alone = useContext && accidental.length === 1 && first && first.x0-accidental[0].x1 > gap*1.35;
  const same = alone || accidental.length > 1 && accidental.every((sign) => sign.label === accidental[0].label);
  const clear = clef !== undefined && accidental.length === 0;
  const key = same ? { type: accidental[0].label, size: accidental.length } : clear ? null : previous.key;
  const meterFigures = header.filter(({ label }) => label.startsWith('meter')).sort((a, b) => a.y-b.y);
  const [upper, lower] = meterFigures.map((figure) => Number(figure.label.slice(5)));
  const meter = upper && [2, 4, 8, 16].includes(lower) ? [upper, lower] : previous.meter;
  return { clef: clef?.label ?? previous.clef, key, meter, excluded: new Set([...accidental, ...meterFigures, clef]) };
}

function findStem(head, contours, gap) {
  const match = [];
  for (const path of contours) {
    if (path.width > gap*.24 || path.height < 2.1*gap || path.height > 7.5*gap) continue;
    const up = Math.abs(path.x-head.x1) < Math.abs(path.x-head.x0);
    const root = up ? path.y1 : path.y0, tip = up ? path.y0 : path.y1;
    const edge = up ? head.x1 : head.x0;
    const cost = Math.abs(path.x-edge)/gap+Math.abs(root-head.y)/gap;
    if (Math.abs(path.x-edge) < gap*.21 && Math.abs(root-head.y) < gap*.42) match.push({ path, up, tip, cost });
  }
  return match.sort((a, b) => a.cost-b.cost)[0];
}

function beamCrossing(outline, x) {
  const vertices = outline.commands.filter((cmd) => cmd.type === 0 || cmd.type === 1).flatMap((cmd) => cmd.vertices);
  const ys = [];
  for (const [[x1, y1], [x2, y2]] of vertices.map((v, i) => [v, vertices[(i+1)%vertices.length]])) {
    if (x < Math.min(x1, x2)-.5 || x > Math.max(x1, x2)+.5) continue;
    const t = Math.abs(x2-x1) > .01 ? (x-x1)/(x2-x1) : .5;
    if (t >= -.1 && t <= 1.1) ys.push(y1+t*(y2-y1));
  }
  return ys.length > 1 ? (Math.min(...ys)+Math.max(...ys))/2 : null;
}

function noteDuration(head, contours, decorations, staff) {
  if (head.label === 'half') return 2;
  if (head.label === 'whole') return 4;
  const { gap } = staff;
  const stem = findStem(head, contours, gap);
  if (!stem) return null;
  const flag = decorations.find(({ label, x0, y0, y1 }) => label.startsWith('flag') && label.endsWith(stem.up ? 'up' : 'down') &&
    Math.abs(x0-stem.path.x) < gap*.45 && Math.abs((stem.up ? y0 : y1)-stem.tip) < gap*.55);
  if (flag) return 4/Number(flag.label.match(/\d+/)[0]);
  const beamCandidates = contours.filter((item) => item.fill && item.width > gap*.65 && item.height > gap*.16 &&
    item.height < 3*gap && item.commands.every((cmd) => cmd.type === 0 || cmd.type === 1 || cmd.type === 4) &&
    stem.path.x >= item.x0-.5 && stem.path.x <= item.x1+.5);
  const crossed = beamCandidates.map((item) => beamCrossing(item, stem.path.x)).filter((y) => y !== null && Math.abs(y-stem.tip) < gap*1.9);
  const levels = crossed.some((y) => Math.abs(y-stem.tip) < gap*.62) ? closeGroups(crossed, (y) => y, gap*.2).length : 0;
  return 1/(2**levels);
}

function notePitch(glyph, staff, header, local, decorations) {
  const yStep = Math.round((staff.bottom-glyph.y)/(staff.gap/2));
  const diatonic = yStep+({ G: 30, C: 24, F: 18 }[header.clef]);
  if (!Number.isFinite(diatonic)) return null;
  const octave = Math.floor(diatonic/7), note = (diatonic%7+7)%7;
  const letter = 'CDEFGAB'[note];
  const found = decorations.filter(({ x, x1, y, y1, label }) => alterations.has(label) && x < glyph.x &&
    glyph.x0-x1 < staff.gap*1.7 && glyph.x0-x1 > -staff.gap*.05 &&
    Math.abs((label === 'flat' || label === 'doubleFlat' ? y1-staff.gap*1.17 : y)-glyph.y) < staff.gap*.33).at(-1);
  if (found) local.set(diatonic, alterations.get(found.label));
  const { key } = header;
  const inKey = key && (key.type === 'flat' ? 'BEADGCF' : 'FCGDAEB').slice(0, key.size).includes(letter);
  const semitone = local.get(diatonic) ?? (inKey ? alterations.get(key.type) : 0);
  return 12*(octave+1)+pitches[note]+semitone;
}

function durationWithDot(value, item, group, gap) {
  if (value === null) return null;
  const dots = group.filter((g) => g.label === 'dot' && g.x0 >= item.x1-gap*.12 && g.x0 <= item.x1+gap*1.3 &&
    Math.abs(g.y-item.y) < gap*.6 && !group.some((other) => other !== g && other.label === 'dot' &&
      Math.abs(other.x-g.x) < gap*.1 && Math.abs(Math.abs(other.y-g.y)-gap) < gap*.18)).length;
  return value*(2-.5**Math.min(2, dots));
}

function readMeasure(staff, header, contents, contours, boundaries) {
  const [left, right] = boundaries;
  const decor = contents.filter((item) => item.x >= left && item.x < right && !header.excluded.has(item));
  const inStaff = (y) => y >= staff.top-1.6*staff.gap && y <= staff.bottom+1.6*staff.gap;
  const events = decor.filter((item) => (heads.has(item.label) || rests.has(item.label)) && inStaff(item.y));
  const groups = closeGroups(events, ({ x }) => x, staff.gap*.35);
  const notes = [], problems = [], seenAccidentals = new Map();
  let beat = 0;
  for (const group of groups) {
    let advance = 0;
    for (const item of group) {
      const restDuration = rests.get(item.label);
      const duration = durationWithDot(restDuration ?? noteDuration(item, contours, decor, staff), item, decor, staff.gap);
      if (duration === null) problems.push({ x: item.x, reason: 'geen duidelijke waardestreep, vlag of stok' });
      if (!restDuration) notes.push([beat, duration, notePitch(item, staff, header, seenAccidentals, decor)]);
      if (duration !== null) advance = Math.max(advance, duration);
    }
    beat += advance;
  }
  const expected = header.meter ? header.meter[0]*4/header.meter[1] : null;
  return { left, right, clock: beat, expected, closed: beat === expected && !problems.length, notes, problems };
}

export function readVectorPage(contours, width, shapes, previous, useContext = false) {
  const staffs = readStaves(contours, width), systems = [];
  let state = previous;
  for (const staff of staffs) {
    const initial = classifyForStaff(contours, staff, shapes);
    const glyphs = useContext ? recoverContextGlyphs(initial, contours, staff, shapes) : initial;
    const header = staffHeader(glyphs, staff, state, useContext);
    const edge = measureEdges(contours, glyphs.filter((item) => heads.has(item.label)), staff);
    const groups = edge.slice(0, -1).map((left, i) => [left, edge[i+1]]);
    // Narrow empty repeat and key-change cells are symbols on this boundary, not bars of music.
    const sections = groups.filter(([left, right], index) => {
      const populated = glyphs.some((g) => g.x > left && g.x < right && (heads.has(g.label) || rests.has(g.label)) && !header.excluded.has(g));
      if (populated) return true;
      if (useContext && (index === 0 || index === groups.length-1)) {
        const openingRepeat = glyphs.some((g) => g.label === 'dot' && g.x >= right && g.x < right+staff.gap);
        const courtesy = glyphs.some((g) => alterations.has(g.label) && g.x > left && g.x < right);
        if (openingRepeat || courtesy || index === groups.length-1 && right-left < staff.gap*7) return false;
      }
      return right-left > staff.gap*5;
    });
    state = { key: header.key, clef: header.clef, meter: header.meter };
    systems.push({ staff, ...state, glyphs: glyphs.map(({ label, x, y, distance, font }) => ({ label, x, y, distance, font })),
      measures: sections.map((bounds) => readMeasure(staff, header, glyphs, contours, bounds)) });
  }
  return { systems, state };
}
