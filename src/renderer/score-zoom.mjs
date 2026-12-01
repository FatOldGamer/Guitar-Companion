export const ZOOM_PRESETS = Object.freeze([
  ['fit', 'Paginabreedte'],
  ['work', 'Werkbreedte'],
  ['page', 'Hele pagina'],
  ['actual', '100%'],
  ['large', '125%'],
]);

export function wheelPixels(delta, mode, viewHeight) {
  const unit = mode === 1 ? 16 : mode === 2 ? viewHeight : 1;
  return Number.isFinite(delta) ? delta * unit : 0;
}

export function wheelScale(current, pixels) {
  return Math.round(Math.max(0.25, Math.min(4, current * Math.exp(-pixels * 0.0015))) * 100) / 100;
}

export function paperScale(preset, view, page, chordLimit = Infinity) {
  if (typeof preset === 'number') return preset;
  if (preset === 'actual') return 1;
  if (preset === 'large') return 1.25;
  const width = (view.clientWidth - 24) / page.width;
  const height = preset === 'page' ? (view.clientHeight - 24) / page.height : Infinity;
  const scale = Math.max(0.2, Math.min(preset === 'work' ? 1.45 : 1, width, height));
  // Dense guitar systems remain readable in small windows, with scrolling available.
  return Math.round(Math.min(scale, Math.max(chordLimit, scale * 0.72)) * 10000) / 10000;
}

export function ensembleScale(preset, viewHeight, systemHeight) {
  if (typeof preset === 'number') return preset;
  if (preset === 'large') return 1.25;
  if (preset === 'page') return Math.max(0.25, Math.min(1, (viewHeight - 24) / systemHeight));
  return 1;
}

function clamp(value) {
  return Math.max(0, Math.min(1, value));
}

export function relativePoint(rect, { x, y }) {
  return {
    x: clamp((x - rect.left) / rect.width),
    y: clamp((y - rect.top) / rect.height),
  };
}

export function zoomDisplacement(before, after, point) {
  return {
    left: after.left - before.left + (after.width - before.width) * point.x,
    top: after.top - before.top + (after.height - before.height) * point.y,
  };
}

function anchorElement(view, point, selector) {
  const hit = view.ownerDocument.elementFromPoint(point.x, point.y)?.closest(selector);
  if (hit && view.contains(hit)) return hit;
  let distance = Infinity;
  let nearest;
  for (const element of view.querySelectorAll(selector)) {
    const rect = element.getBoundingClientRect();
    const dy = Math.max(rect.top - point.y, point.y - rect.bottom, 0);
    if (dy < distance) {
      distance = dy;
      nearest = element;
    }
    if (dy === 0) break;
  }
  return nearest;
}

const gutterProperties = ['paddingLeft', 'paddingTop', 'paddingRight', 'paddingBottom'];

function scrollWithGutters(view, surface, { left, top }) {
  const x = view.scrollLeft + left;
  const y = view.scrollTop + top;
  if (surface) {
    const gutters = [
      -x,
      -y,
      x - Math.max(0, view.scrollWidth - view.clientWidth),
      y - Math.max(0, view.scrollHeight - view.clientHeight),
    ].map((value) => Math.max(0, Math.ceil(value)));
    for (const [index, property] of gutterProperties.entries()) {
      if (gutters[index]) surface.style[property] = parseInt(surface.style[property] || '0') + gutters[index] + 'px';
    }
    view.scrollLeft = x + gutters[0];
    view.scrollTop = y + gutters[1];
  } else {
    view.scrollLeft = x;
    view.scrollTop = y;
  }
}

export function zoomAtPoint(view, point, selector, apply, surface) {
  const element = anchorElement(view, point, selector);
  const before = element?.getBoundingClientRect();
  if (surface) for (const property of gutterProperties) surface.style[property] = '';
  apply();
  if (!before?.width || !before.height) return;
  const anchor = relativePoint(before, point);
  scrollWithGutters(view, surface, zoomDisplacement(before, element.getBoundingClientRect(), anchor));
  if (surface) {
    const residual = zoomDisplacement(before, element.getBoundingClientRect(), anchor);
    if (Math.abs(residual.top) > 1 || Math.abs(residual.left) > 1) scrollWithGutters(view, surface, residual);
  }
}

export function attachWheelZoom(view, { accepts, change, guard = () => true }) {
  let frame = 0;
  let pixels = 0;
  let point;
  view.addEventListener(
    'wheel',
    (event) => {
      if (!accepts(event) || !guard()) return;
      event.preventDefault();
      point = { x: event.clientX, y: event.clientY };
      pixels += wheelPixels(event.deltaY, event.deltaMode, view.clientHeight);
      if (frame) return;
      frame = globalThis.requestAnimationFrame(() => {
        frame = 0;
        const delta = pixels;
        pixels = 0;
        if (view.isConnected && !view.hidden && delta && guard()) change(view, point, delta);
      });
    },
    { passive: false },
  );
}
