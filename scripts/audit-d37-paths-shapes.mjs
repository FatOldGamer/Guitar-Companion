import fs from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { createCanvas } from '@napi-rs/canvas';
import { getDocument, OPS } from 'pdfjs-dist/legacy/build/pdf.mjs';

const require = createRequire(import.meta.url);
const pdfRoot = path.resolve(path.dirname(require.resolve('pdfjs-dist/legacy/build/pdf.mjs')), '../..');
const resource = (name) => path.join(pdfRoot, name).replaceAll('\\', '/') + '/';
const commandSize = [2, 2, 6, 4, 0];
const fillKinds = new Set([OPS.fill, OPS.eoFill, OPS.fillStroke, OPS.eoFillStroke, OPS.closeFillStroke, OPS.closeEOFillStroke]);
const strokeKinds = new Set([OPS.stroke, OPS.closeStroke, OPS.fillStroke, OPS.eoFillStroke, OPS.closeFillStroke, OPS.closeEOFillStroke]);

const standard = new Map([
  [0xe050, 'G'], [0xe05c, 'C'], [0xe062, 'F'], [0xe0a2, 'whole'], [0xe0a3, 'half'], [0xe0a4, 'head'],
  [0xe1e7, 'dot'], [0xe240, 'flag8up'], [0xe241, 'flag8down'], [0xe242, 'flag16up'], [0xe243, 'flag16down'],
  [0xe244, 'flag32up'], [0xe245, 'flag32down'], [0xe260, 'flat'], [0xe261, 'natural'], [0xe262, 'sharp'],
  [0xe263, 'doubleSharp'], [0xe264, 'doubleFlat'], [0xe4e3, 'restWhole'], [0xe4e4, 'restHalf'],
  [0xe4e5, 'restQuarter'], [0xe4e6, 'rest8'], [0xe4e7, 'rest16'], [0xe4e8, 'rest32'],
  ...Array.from({ length: 10 }, (_, n) => [0xe080 + n, `meter${n}`]),
]);
const legacy = new Map(Object.entries({ 'œ': 'head', '˙': 'half', w: 'whole', '&': 'G', '?': 'F',
  '#': 'sharp', b: 'flat', n: 'natural', 'Œ': 'restQuarter', '‰': 'rest8', '≈': 'rest16', j: 'flag8up', J: 'flag8down', '.': 'dot' }));

export async function openScore(file) {
  return getDocument({
    data: new Uint8Array(await fs.readFile(file)), verbosity: 0, disableFontFace: true, useSystemFonts: false,
    useWorkerFetch: false, stopAtErrors: true, cMapPacked: true, cMapUrl: resource('cmaps'),
    standardFontDataUrl: resource('standard_fonts'), wasmUrl: resource('wasm'),
  });
}

function multiply([a, b, c, d, e, f], [g, h, i, j, k, l]) {
  return [a*g+c*h, b*g+d*h, a*i+c*j, b*i+d*j, a*k+c*l+e, b*k+d*l+f];
}

function points(sequence, transform) {
  const result = [];
  for (let i = 0; i < sequence.length;) {
    const type = sequence[i++], size = commandSize[type];
    if (size === undefined || i + size > sequence.length) throw Error(`Onbekende tekenopdracht ${type}`);
    const vertices = [];
    for (let j = 0; j < size; j += 2) vertices.push(transform(sequence[i++], sequence[i++]));
    result.push({ type, vertices });
  }
  return result;
}

function pointTransform([a, b, c, d, e, f]) {
  return (x, y) => [a*x+c*y+e, b*x+d*y+f];
}

function bounds(coords) {
  const xs = coords.map(([x]) => x), ys = coords.map(([, y]) => y);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

function oneOutline(sequence, transform, boundingBox) {
  const commands = points(sequence, transform);
  const [x0, y0, x1, y1] = boundingBox ?? bounds(commands.flatMap(({ vertices }) => vertices));
  return { commands, x0, y0, x1, y1, width: x1-x0, height: y1-y0, x: (x0+x1)/2, y: (y0+y1)/2 };
}

export function extractContours(page, operatorList) {
  const matrix = page.getViewport({ scale: 1 }).transform;
  let state = { matrix, light: false };
  const contours = [], previous = [];
  for (const [index, op] of operatorList.fnArray.entries()) {
    const args = operatorList.argsArray[index];
    if (op === OPS.save || op === OPS.paintFormXObjectBegin) previous.push(state);
    if (op === OPS.restore || op === OPS.paintFormXObjectEnd) state = previous.pop() ?? state;
    if (op === OPS.transform || (op === OPS.paintFormXObjectBegin && args[0])) {
      state = { ...state, matrix: multiply(state.matrix, op === OPS.transform ? args : args[0]) };
    }
    if (op === OPS.setFillRGBColor) state = { ...state, light: /^#(?:[c-f][0-9a-f]){3}$/i.test(args[0]) };
    if (op !== OPS.constructPath || !args[2] || !args[1]?.[0]) continue;
    const [kind, [sequence], [left, top, right, bottom]] = args;
    const fill = !state.light && fillKinds.has(kind), stroke = strokeKinds.has(kind);
    if (!fill && !stroke) continue;
    const transform = pointTransform(state.matrix);
    const box = bounds([transform(left, top), transform(right, top), transform(left, bottom), transform(right, bottom)]);
    contours.push({ ...oneOutline(sequence, transform, box), fill, stroke, evenOdd: kind === OPS.eoFill });
  }
  return contours;
}

const size = 28, rasterSize = 70;
const context = createCanvas(rasterSize, rasterSize).getContext('2d');

function paintOutline(outline) {
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.clearRect(0, 0, rasterSize, rasterSize);
  const sx = (rasterSize-4)/outline.width, sy = (rasterSize-4)/outline.height;
  context.setTransform(sx, 0, 0, sy, 2-outline.x0*sx, 2-outline.y0*sy);
  context.beginPath();
  for (const { type, vertices } of outline.commands) {
    const coords = vertices.flat();
    if (type === 0) context.moveTo(...coords);
    if (type === 1) context.lineTo(...coords);
    if (type === 2) context.bezierCurveTo(...coords);
    if (type === 3) context.quadraticCurveTo(...coords);
    if (type === 4) context.closePath();
  }
  context.fill(outline.evenOdd ? 'evenodd' : 'nonzero');
  return context.getImageData(0, 0, rasterSize, rasterSize).data;
}

export function mask(outline) {
  if (!(outline.width > 0 && outline.height > 0)) return null;
  const data = paintOutline(outline);
  const opaque = (x, y) => data[(y*rasterSize+x)*4+3] >= 128;
  let left = rasterSize, right = 0, top = rasterSize, bottom = 0;
  for (let y = 0; y < rasterSize; y++) for (let x = 0; x < rasterSize; x++) if (opaque(x, y)) {
    left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y);
  }
  if (left > right) return null;
  const bitmap = new Uint8Array(size*size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    bitmap[y*size+x] = +opaque(Math.round(left+x*(right-left)/(size-1)), Math.round(top+y*(bottom-top)/(size-1)));
  }
  const width = outline.width*(right-left+1)/(rasterSize-4), height = outline.height*(bottom-top+1)/(rasterSize-4);
  return { bitmap, aspect: width/height };
}

function sourceLabel(font, symbol) {
  if (/(^|\+)(Leland|FinaleMaestro|Bravura)(?:$|-)/.test(font)) return standard.get(symbol?.codePointAt(0));
  if (/(^|\+)Petrucci(?:$|-)/.test(font)) return legacy.get(symbol);
}

export async function pageExamples(page, operators) {
  let currentFont;
  const examples = new Map();
  for (const [index, op] of operators.fnArray.entries()) {
    const args = operators.argsArray[index];
    if (op === OPS.setFont) currentFont = args[0];
    if (!currentFont || op !== OPS.showText || !page.commonObjs.has(currentFont)) continue;
    const font = page.commonObjs.get(currentFont).name;
    for (const glyph of args[0]) {
      if (!glyph || typeof glyph !== 'object') continue;
      const label = sourceLabel(font, glyph.unicode);
      if (!label || !glyph.fontChar) continue;
      const key = `${currentFont}_path_${glyph.fontChar}`;
      if (examples.has(key)) { examples.get(key).observations++; continue; }
      if (!page.commonObjs.has(key)) continue;
      const render = page.commonObjs.get(key).path;
      if (render.length < 6) continue;
      const contour = oneOutline(render, (x, y) => [x, -y]);
      const signature = mask(contour);
      if (!signature) continue;
      examples.set(key, { font: font.split('+').at(-1), label, observations: 1, ...signature });
    }
  }
  return [...examples.values()];
}

function distance(a, b) {
  let union = 0, intersection = 0;
  for (let i = 0; i < a.bitmap.length; i++) {
    union += a.bitmap[i] | b.bitmap[i];
    intersection += a.bitmap[i] & b.bitmap[i];
  }
  return 1-intersection/Math.max(1, union)+.25*Math.abs(Math.log(a.aspect/b.aspect));
}

export function nearest(shapes, example) {
  const labels = new Map();
  for (const shape of shapes) {
    const value = distance(example, shape);
    if (!labels.has(shape.label) || labels.get(shape.label).distance > value) labels.set(shape.label, { ...shape, distance: value });
  }
  return [...labels.values()].sort((a, b) => a.distance-b.distance).slice(0, 3).map(({ label, distance, font }) => ({ label, distance, font }));
}

export function classify(outline, shapes) {
  const signature = mask(outline);
  return signature ? nearest(shapes, signature) : [];
}
