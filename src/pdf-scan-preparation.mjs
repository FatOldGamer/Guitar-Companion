export const SCAN_PREPARATION_MODES = Object.freeze(['grayscale', 'paper']);
export const MAX_SCAN_PREPARATION_PAGES = 8;

const TILE_SIZE = 128;
const INK_LIMIT = 96;
const PAPER_TARGET = 250;
const MAX_LIFT = 36;

function estimatePaper(gray, width, left, top, right, bottom) {
  const histogram = new Uint32Array(32);
  let samples = 0;
  for (let y = top; y < bottom; y += 3) {
    for (let x = left; x < right; x += 3) {
      histogram[gray[y * width + x] >> 3]++;
      samples++;
    }
  }
  const paperRank = Math.ceil(samples * 0.8);
  for (let bucket = 0, count = 0; bucket < histogram.length; bucket++) {
    count += histogram[bucket];
    if (count < paperRank) continue;
    const level = bucket * 8 + 4;
    // A tile with no credible light paper should not brighten dark material.
    return level >= 188 ? Math.min(MAX_LIFT, Math.max(0, PAPER_TARGET - level)) : 0;
  }
  return 0;
}

function paperField({ width, height, gray }, columns, rows) {
  const lift = new Uint8Array(columns * rows);
  for (let row = 0; row < rows; row++) {
    const top = Math.floor((row * height) / rows);
    const bottom = Math.floor(((row + 1) * height) / rows);
    for (let column = 0; column < columns; column++) {
      const left = Math.floor((column * width) / columns);
      const right = Math.floor(((column + 1) * width) / columns);
      lift[row * columns + column] = estimatePaper(gray, width, left, top, right, bottom);
    }
  }
  return lift;
}

function tileAxis(size, tiles) {
  const lower = new Uint16Array(size);
  const upper = new Uint16Array(size);
  const fraction = new Float32Array(size);
  for (let pixel = 0; pixel < size; pixel++) {
    const coordinate = Math.min(tiles - 1, Math.max(0, ((pixel + 0.5) * tiles) / size - 0.5));
    lower[pixel] = Math.floor(coordinate);
    upper[pixel] = Math.min(tiles - 1, lower[pixel] + 1);
    fraction[pixel] = coordinate - lower[pixel];
  }
  return { lower, upper, fraction };
}

function brightenPaper(image) {
  const { width, height, gray } = image;
  if (!gray.some((value) => value <= 145)) return image;
  const columns = Math.ceil(width / TILE_SIZE);
  const rows = Math.ceil(height / TILE_SIZE);
  const lift = paperField(image, columns, rows);
  if (!lift.some(Boolean)) return image;
  const across = tileAxis(width, columns);
  const down = tileAxis(height, rows);
  const adjusted = gray.slice();
  for (let y = 0; y < height; y++) {
    const start = y * width;
    const top = down.lower[y] * columns;
    const bottom = down.upper[y] * columns;
    const vertical = down.fraction[y];
    for (let x = 0; x < width; x++) {
      const index = start + x;
      const value = gray[index];
      if (value <= INK_LIMIT || value >= PAPER_TARGET) continue;
      const left = across.lower[x];
      const right = across.upper[x];
      const horizontal = across.fraction[x];
      const upperLift = lift[top + left] * (1 - horizontal) + lift[top + right] * horizontal;
      const lowerLift = lift[bottom + left] * (1 - horizontal) + lift[bottom + right] * horizontal;
      const amount = upperLift * (1 - vertical) + lowerLift * vertical;
      const weight = Math.min(1, (value - INK_LIMIT) / (PAPER_TARGET - amount - INK_LIMIT));
      adjusted[index] = Math.min(PAPER_TARGET, Math.round(value + amount * weight));
    }
  }
  return { ...image, gray: adjusted };
}

// The caller renders the page to grayscale without another JPEG encoding step.
// Paper correction is optional and keeps the original pixel geometry intact.
export function prepareScanImage(image, mode) {
  return mode === 'paper' ? brightenPaper(image) : image;
}
