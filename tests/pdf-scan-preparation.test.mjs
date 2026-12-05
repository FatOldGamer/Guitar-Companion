import assert from 'node:assert/strict';
import test from 'node:test';
import { prepareScanImage, SCAN_PREPARATION_MODES } from '../src/pdf-scan-preparation.mjs';

function page(width, height, paper) {
  return { width, height, gray: new Uint8Array(width * height).fill(paper) };
}

test('grayscale is the existing lossless raster with its original pixel geometry', () => {
  assert.deepEqual(SCAN_PREPARATION_MODES, ['grayscale', 'paper']);
  const image = page(42, 70, 220);
  image.gray[300] = 45;
  assert.equal(prepareScanImage(image, 'grayscale'), image);
});

test('paper correction leaves blank frames and clean engravings untouched', () => {
  const blank = page(200, 125, 210);
  assert.equal(prepareScanImage(blank, 'paper'), blank);
  const clean = page(200, 125, 255);
  clean.gray[800] = 27;
  clean.gray[802] = 175;
  assert.equal(prepareScanImage(clean, 'paper'), clean);
});

test('paper normalization keeps dark and pale engraving in place without mutating its input', () => {
  const input = page(256, 180, 218);
  const darkLine = 75 * input.width;
  const paleHead = 50 * input.width + 90;
  const paleDot = 48 * input.width + 112;
  input.gray.fill(58, darkLine + 20, darkLine + 230);
  input.gray[paleHead] = 147;
  input.gray[paleDot] = 194;
  const original = input.gray.slice();
  const result = prepareScanImage(input, 'paper');
  assert.deepEqual(input.gray, original);
  assert.notEqual(result.gray, input.gray);
  assert.equal(result.width, input.width);
  assert.equal(result.height, input.height);
  assert.equal(result.gray[darkLine + 130], 58);
  for (const mark of [paleHead, paleDot]) {
    assert.ok(result.gray[mark + 1] >= 243, 'Paper near the engraving is lightened.');
    assert.ok(result.gray[mark + 1] - result.gray[mark] >= original[mark + 1] - original[mark]);
  }
});

test('local shadows receive a smooth, bounded change and dark material is preserved', () => {
  const image = page(384, 130, 252);
  for (let y = 0; y < image.height; y++) {
    image.gray.fill(212, y * image.width, y * image.width + 128);
    image.gray.fill(232, y * image.width + 128, y * image.width + 256);
    image.gray[y * image.width + 18] = 90;
  }
  const row = 67 * image.width;
  const output = prepareScanImage(image, 'paper').gray;
  assert.equal(output[row + 18], 90);
  assert.equal(output[row + 360], 252);
  assert.ok(output[row + 25] > 242);
  assert.ok(Math.abs(output[row + 127] - output[row + 124]) <= 2);
  assert.ok(output[row + 18 + 1] - image.gray[row + 18 + 1] <= 36);
  const uncertain = page(120, 90, 130);
  assert.equal(prepareScanImage(uncertain, 'paper'), uncertain);
});
