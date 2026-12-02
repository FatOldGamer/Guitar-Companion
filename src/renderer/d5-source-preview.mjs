import { readPdf, scanCanvasBounds } from '../scan-preview.mjs';
import { MAX_PDF_BYTES } from '../pdf-limits.mjs';
import { loadSource, measureSourcePosition, sourceDigest, sourcePageForMeasure } from '../source-review.mjs';
import { createOriginalMarkers } from './d5-source-markers.mjs';

function showStatus(host, state, message) {
  const status = host.querySelector('[data-d5-source-message]');
  host.dataset.d5SourceState = state;
  status.hidden = !message;
  status.textContent = message;
}

function updateNavigation(host, number, count) {
  const previous = host.querySelector('[data-d5-source-prev]');
  const next = host.querySelector('[data-d5-source-next]');
  const active = host.ownerDocument.activeElement;
  host.querySelector('[data-d5-source-page]').textContent = count > 1 ? `Pagina ${number} van ${count}` : '';
  previous.hidden = number <= 1;
  next.hidden = number >= count;
  if (active === previous && previous.hidden && !next.hidden) next.focus({ preventScroll: true });
  if (active === next && next.hidden && !previous.hidden) previous.focus({ preventScroll: true });
}

async function closePdf(pdf) {
  try {
    await pdf?.destroy();
  } catch {
    // A cancelled read can already have disposed the PDF worker.
  }
}

async function originalBytes({ hash, readSource }) {
  const attached = readSource?.();
  const original = attached ?? (hash ? await loadSource(hash) : null);
  if (!original) return null;
  const bytes = original.bytes;
  if (!(bytes instanceof Uint8Array) || !bytes.length || bytes.length > MAX_PDF_BYTES) {
    throw Error('Het bronbestand kan niet worden geopend.');
  }
  if (attached && hash && (await sourceDigest(bytes)) !== hash) {
    throw Error('Het gekoppelde bestand wijkt af van het opgeslagen origineel.');
  }
  return bytes;
}

function mappedPage(view, pageCount) {
  return sourcePageForMeasure(view.score, view.selected, pageCount, view.partId);
}

function markKey(view) {
  const bar = (view.score.parts.find((part) => part.id === view.partId)?.measures ?? view.score.measures)[
    view.selected
  ];
  if (!bar || bar.compositionInserted === true || bar.sourceMeasureIndex === null) return null;
  return bar.sourceMeasureIndex ?? view.selected;
}

function sourcePosition(view, pageCount) {
  if (markKey(view) === null) return null;
  return (
    view.manualPositions.get(markKey(view)) ?? measureSourcePosition(view.score, view.selected, pageCount, view.partId)
  );
}

function paintPdfPage(canvas, page) {
  const natural = page.getViewport({ scale: 1 });
  const bounds = scanCanvasBounds(natural.width, natural.height);
  canvas.width = bounds.width;
  canvas.height = bounds.height;
  return page.render({
    canvasContext: canvas.getContext('2d', { alpha: false }),
    viewport: page.getViewport({ scale: bounds.scale }),
  });
}

function bindPageNavigation(host, signal, shift, dispose) {
  host.querySelector('[data-d5-source-prev]').addEventListener('click', () => shift(-1), { signal });
  host.querySelector('[data-d5-source-next]').addEventListener('click', () => shift(1), { signal });
  signal.addEventListener('abort', dispose, { once: true });
}

function finishPage(host, canvas, number) {
  canvas.hidden = false;
  canvas.dataset.d5OriginalRendered = String(number);
  showStatus(host, 'ready', '');
}

function createPdfViewer(host, pdf, signal) {
  const canvas = host.querySelector('canvas');
  let pageNumber = 0;
  let ticket = 0;
  let drawing;
  let queued = Promise.resolve();
  let view;
  const markers = createOriginalMarkers(host, canvas, {
    signal,
    onPosition: (position) => {
      view.manualPositions.set(markKey(view), position);
      syncMarker();
    },
  });
  function syncMarker() {
    if (!view) return;
    const definition = sourcePosition(view, pdf.numPages);
    const page = Number(canvas.dataset.d5OriginalRendered);
    markers.show({
      label: view.label,
      measure: view.selected,
      page,
      expectedPage: mappedPage(view, pdf.numPages),
      definition,
      canMark: markKey(view) !== null,
    });
  }
  async function renderPage(number, version) {
    if (signal.aborted || version !== ticket) return;
    try {
      const page = await pdf.getPage(number);
      if (signal.aborted || version !== ticket) return;
      drawing = paintPdfPage(canvas, page);
      await drawing.promise;
      if (signal.aborted || version !== ticket) return;
      finishPage(host, canvas, number);
      syncMarker();
    } catch (error) {
      if (!signal.aborted && version === ticket && error.name !== 'RenderingCancelledException') {
        canvas.hidden = true;
        delete canvas.dataset.d5OriginalRendered;
        syncMarker();
        showStatus(host, 'error', 'De bronpagina kan niet worden weergegeven.');
      }
    } finally {
      drawing = undefined;
    }
  }

  function show(number) {
    if (signal.aborted || number < 1 || number > pdf.numPages || pageNumber === number) return queued;
    pageNumber = number;
    const version = ++ticket;
    delete canvas.dataset.d5OriginalRendered;
    syncMarker();
    if (drawing) drawing.cancel();
    showStatus(host, 'loading', '');
    updateNavigation(host, pageNumber, pdf.numPages);
    queued = queued.then(() => renderPage(number, version));
    return queued;
  }

  bindPageNavigation(
    host,
    signal,
    (offset) => void show(pageNumber + offset),
    () => {
      drawing?.cancel();
      void queued.then(() => closePdf(pdf));
    },
  );
  return {
    focus(next) {
      const changed = !view || view.selected !== next.selected;
      view = next;
      const target = sourcePosition(view, pdf.numPages)?.page ?? mappedPage(view, pdf.numPages);
      if (!pageNumber || (changed && target && target !== pageNumber)) return show(target ?? 1);
      syncMarker();
      return queued;
    },
  };
}

function showSourceImage(host, kind, bytes, signal) {
  const image = host.querySelector('img');
  const objectUrl = URL.createObjectURL(new Blob([bytes], { type: `image/${kind}` }));
  signal.addEventListener('abort', () => URL.revokeObjectURL(objectUrl), { once: true });
  image.addEventListener(
    'load',
    () => {
      if (signal.aborted) return;
      image.hidden = false;
      image.dataset.d5OriginalRendered = '1';
      showStatus(host, 'ready', '');
    },
    { once: true, signal },
  );
  image.addEventListener(
    'error',
    () => {
      if (!signal.aborted) showStatus(host, 'error', 'Van deze scan is geen voorbeeld beschikbaar.');
    },
    { once: true, signal },
  );
  image.src = objectUrl;
}

export function createOriginalPreview(host, firstView) {
  const controller = new globalThis.AbortController();
  const { signal } = controller;
  let view = firstView;
  let viewer;
  return {
    host,
    key: firstView.key,
    async open() {
      try {
        showStatus(host, 'loading', 'Bron wordt geladen…');
        const bytes = await originalBytes(firstView);
        if (signal.aborted) return;
        if (!bytes) {
          showStatus(host, 'empty', 'Het oorspronkelijke bestand is niet gekoppeld.');
          return;
        }
        if (firstView.kind !== 'pdf') {
          showSourceImage(host, firstView.kind, bytes, signal);
          return;
        }
        const pdf = await readPdf(bytes, { signal });
        if (signal.aborted) {
          await closePdf(pdf);
          return;
        }
        if (!Number.isInteger(pdf.numPages) || pdf.numPages < 1) {
          await closePdf(pdf);
          throw Error('Het bronbestand heeft geen weer te geven pagina’s.');
        }
        viewer = createPdfViewer(host, pdf, signal);
        await viewer.focus(view);
      } catch (error) {
        if (!signal.aborted) showStatus(host, 'error', error.message || 'De bron kan niet worden geopend.');
      }
    },
    update(next) {
      view = next;
      if (viewer) void viewer.focus(next);
    },
    dispose: () => controller.abort(),
  };
}
