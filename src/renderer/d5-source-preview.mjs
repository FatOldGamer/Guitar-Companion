import { readPdf, scanCanvasBounds } from '../scan-preview.mjs';
import { loadSource, sourceDigest, sourcePageForMeasure } from '../source-review.mjs';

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
  if (!(bytes instanceof Uint8Array) || !bytes.length || bytes.length > 20 * 1024 * 1024) {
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

function createPdfViewer(host, pdf, signal) {
  const canvas = host.querySelector('canvas');
  let pageNumber = 0;
  let ticket = 0;
  let drawing;
  let queued = Promise.resolve();
  async function renderPage(number, version) {
    if (signal.aborted || version !== ticket) return;
    try {
      const page = await pdf.getPage(number);
      if (signal.aborted || version !== ticket) return;
      const natural = page.getViewport({ scale: 1 });
      const bounds = scanCanvasBounds(natural.width, natural.height);
      canvas.width = bounds.width;
      canvas.height = bounds.height;
      drawing = page.render({
        canvasContext: canvas.getContext('2d', { alpha: false }),
        viewport: page.getViewport({ scale: bounds.scale }),
      });
      await drawing.promise;
      if (signal.aborted || version !== ticket) return;
      canvas.hidden = false;
      canvas.dataset.d5OriginalRendered = String(number);
      showStatus(host, 'ready', '');
    } catch (error) {
      if (!signal.aborted && version === ticket && error.name !== 'RenderingCancelledException') {
        canvas.hidden = true;
        delete canvas.dataset.d5OriginalRendered;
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
    if (drawing) drawing.cancel();
    showStatus(host, 'loading', '');
    updateNavigation(host, pageNumber, pdf.numPages);
    queued = queued.then(() => renderPage(number, version));
    return queued;
  }

  signal.addEventListener(
    'abort',
    () => {
      drawing?.cancel();
      void queued.then(() => closePdf(pdf));
    },
    { once: true },
  );
  host.querySelector('[data-d5-source-prev]').addEventListener('click', () => void show(pageNumber - 1), { signal });
  host.querySelector('[data-d5-source-next]').addEventListener('click', () => void show(pageNumber + 1), { signal });
  return { show, pageCount: pdf.numPages };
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
        await viewer.show(mappedPage(view, viewer.pageCount) ?? 1);
      } catch (error) {
        if (!signal.aborted) showStatus(host, 'error', error.message || 'De bron kan niet worden geopend.');
      }
    },
    update(next) {
      const previous = view;
      view = next;
      if (!viewer) return;
      const page = mappedPage(view, viewer.pageCount);
      if (page && (previous.selected !== view.selected || page !== mappedPage(previous, viewer.pageCount))) {
        void viewer.show(page);
      }
    },
    dispose: () => controller.abort(),
  };
}
