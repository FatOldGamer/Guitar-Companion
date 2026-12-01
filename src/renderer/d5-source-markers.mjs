import { validSourceRectangle } from '../source-review.mjs';

function point(event, canvas) {
  const { top, left, width, height } = canvas.getBoundingClientRect();
  const fraction = (value) => Math.min(1, Math.max(0, value));
  return [fraction((event.clientX - left) / width), fraction((event.clientY - top) / height)];
}

function rectangle(page, first, last) {
  return {
    page,
    left: Math.min(first[0], last[0]),
    top: Math.min(first[1], last[1]),
    right: Math.max(first[0], last[0]),
    bottom: Math.max(first[1], last[1]),
  };
}

function paint(marker, canvas, position) {
  marker.hidden = !position || canvas.hidden;
  if (marker.hidden) return;
  const { left, top, right, bottom } = position;
  marker.style.left = `${canvas.offsetLeft + canvas.clientWidth * left}px`;
  marker.style.top = `${canvas.offsetTop + canvas.clientHeight * top}px`;
  marker.style.width = `${canvas.clientWidth * (right - left)}px`;
  marker.style.height = `${canvas.clientHeight * (bottom - top)}px`;
}

function matchText(label, expectedPage, definition) {
  if (definition)
    return `Maat ${label} · ${definition.manual ? 'zelf aangewezen' : 'gekoppeld'} op pagina ${definition.page}`;
  if (expectedPage) return `Maat ${label} · bronpagina ${expectedPage}. Zoek de maat in het origineel.`;
  return `Maat ${label} · zoek de maat en bronpagina in het origineel.`;
}

function completedRectangle(draft) {
  return validSourceRectangle(draft) && draft.right - draft.left > 0.008 && draft.bottom - draft.top > 0.008;
}

function bindPointerDrag(canvas, { signal, enabled, update, finish }) {
  let drag;
  function clear() {
    if (drag && canvas.hasPointerCapture(drag.id)) canvas.releasePointerCapture(drag.id);
    drag = undefined;
  }
  canvas.addEventListener(
    'pointerdown',
    (event) => {
      if (!enabled() || event.button !== 0 || drag) return;
      event.preventDefault();
      drag = { id: event.pointerId, start: point(event, canvas) };
      canvas.setPointerCapture(event.pointerId);
    },
    { signal },
  );
  canvas.addEventListener(
    'pointermove',
    (event) => {
      if (event.pointerId === drag?.id) update(drag.start, point(event, canvas));
    },
    { signal },
  );
  canvas.addEventListener(
    'pointerup',
    (event) => {
      if (event.pointerId === drag?.id) {
        update(drag.start, point(event, canvas));
        finish(true);
      }
    },
    { signal },
  );
  canvas.addEventListener(
    'pointercancel',
    (event) => {
      if (event.pointerId === drag?.id) finish(false);
    },
    { signal },
  );
  return clear;
}

function bindMarkerMode(host, button, signal, { active, toggle }) {
  button.addEventListener('click', toggle, { signal });
  host.addEventListener(
    'keydown',
    (event) => {
      if (!active() || event.key !== 'Escape') return;
      event.stopPropagation();
      event.preventDefault();
      toggle();
    },
    { signal },
  );
}

export function createOriginalMarkers(host, canvas, { signal, onPosition }) {
  const marker = host.querySelector('[data-d5-source-marker]');
  const cue = host.querySelector('[data-d5-source-match]');
  const button = host.querySelector('[data-d5-source-point]');
  const media = canvas.parentElement;
  let context = {};
  let drawing, draft;

  function draw(scroll = false) {
    const position = draft ?? (context.definition?.page === context.page ? context.definition : null);
    paint(marker, canvas, position);
    if (scroll && !marker.hidden) {
      const { top, bottom } = marker.getBoundingClientRect(),
        view = media.getBoundingClientRect();
      if (top < view.top || bottom > view.bottom) media.scrollTop += top - view.top - 8;
    }
  }

  function cancel() {
    clearDrag();
    drawing = false;
    draft = undefined;
    delete canvas.dataset.d5Marking;
    button.setAttribute('aria-pressed', 'false');
  }

  function showCue() {
    const { label, page, expectedPage, definition } = context;
    cue.hidden = label === undefined;
    cue.textContent = cue.hidden
      ? ''
      : drawing
        ? `Sleep een kader rond maat ${label}. Escape annuleert.`
        : matchText(label, expectedPage, definition);
    button.hidden = label === undefined || !page || !context.canMark || Boolean(definition && !definition.manual);
    button.textContent = drawing ? 'Annuleren' : definition?.manual ? 'Aanwijzing aanpassen' : 'Wijs maat aan';
  }

  function finish(save) {
    const position = save && completedRectangle(draft) ? draft : null;
    cancel();
    if (position) onPosition({ ...position, manual: true });
    showCue();
    draw();
  }

  const sizeObserver = new globalThis.ResizeObserver(() => draw());
  sizeObserver.observe(canvas);
  signal.addEventListener('abort', () => sizeObserver.disconnect(), { once: true });
  bindMarkerMode(host, button, signal, {
    active: () => drawing,
    toggle: () => {
      if (drawing) cancel();
      else {
        drawing = true;
        canvas.dataset.d5Marking = '';
        button.setAttribute('aria-pressed', 'true');
      }
      showCue();
      draw();
    },
  });
  const clearDrag = bindPointerDrag(canvas, {
    signal,
    enabled: () => drawing,
    finish,
    update: (start, end) => {
      draft = rectangle(context.page, start, end);
      draw();
    },
  });
  return {
    show(next) {
      const changed = next.measure !== context.measure || next.page !== context.page;
      if (changed) cancel();
      context = next;
      showCue();
      draw(changed);
    },
  };
}
