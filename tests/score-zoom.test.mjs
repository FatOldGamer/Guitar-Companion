import assert from 'node:assert/strict';
import { test } from 'node:test';
import { relativePoint, wheelPixels, wheelScale, zoomAtPoint } from '../src/renderer/score-zoom.mjs';

test('zoom werkt met pixels en regels, in hele procenten met grenzen 25% en 400%', () => {
  assert.equal(wheelPixels(-4, 1, 200), -64);
  assert.equal(wheelPixels(2, 2, 200), 400);
  assert.equal(wheelScale(1, -64), 1.1);
  assert.equal(wheelScale(0.26, 900), 0.25);
  assert.equal(wheelScale(3.9, -900), 4);
});

test('zoomen verankert het muispunt aan de pagina, ook na een gewijzigde paginamarge', () => {
  let frame = { top: 50, left: 100, width: 400, height: 800, bottom: 850 };
  const page = { getBoundingClientRect: () => frame };
  const view = {
    ownerDocument: { elementFromPoint: () => ({ closest: () => page }) },
    contains: (element) => element === page,
    scrollTop: 600,
    scrollLeft: 10,
  };
  const pointer = { x: 200, y: 450 };
  const point = relativePoint(frame, pointer);
  assert.deepEqual(point, { x: 0.25, y: 0.5 });
  zoomAtPoint(view, pointer, '.paper', () => {
    frame = { top: 112, left: 93, width: 600, height: 1200, bottom: 1312 };
  });
  assert.equal(view.scrollLeft, 53);
  assert.equal(view.scrollTop, 862);
});
