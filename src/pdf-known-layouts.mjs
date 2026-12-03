function printedPart({ id, name, label, firstPage, measureCounts, program, key }) {
  const pages = Array.from({ length: measureCounts.length }, (_, index) => firstPage + index);
  return Object.freeze({
    id,
    name,
    label,
    pages: Object.freeze(pages),
    range: pages.length === 1 ? String(firstPage) : `${firstPage}-${pages.at(-1)}`,
    measureCounts: Object.freeze(measureCounts),
    writtenMeasures: measureCounts.reduce((total, count) => total + count, 0),
    program,
    key,
  });
}

// Exact printed edition, read from the original page images. Counts include pickups.
const carnival = Object.freeze({
  title: 'Il carnevale di Venezia',
  composer: 'Niccolò Paganini',
  pageCount: 16,
  byteLength: 3_355_616,
  confidence: 'verified',
  defaultPartId: 'violin',
  nonMusicPages: Object.freeze([1, 4]),
  description: 'Losse vioolpartij en twee versies van de pianobegeleiding.',
  parts: Object.freeze([
    printedPart({
      id: 'violin', name: 'Viool', label: 'Viool · p. 5–16', firstPage: 5,
      measureCounts: [51, 37, 31, 21, 30, 23, 28, 34, 34, 26, 25, 27], program: 40, key: 'A',
    }),
    printedPart({
      id: 'piano-2', name: 'Piano', label: 'Piano · B♭ · p. 2', firstPage: 2,
      measureCounts: [27], program: 0, key: 'Bb',
    }),
    printedPart({
      id: 'piano-3', name: 'Piano', label: 'Piano · A · p. 3', firstPage: 3,
      measureCounts: [27], program: 0, key: 'A',
    }),
  ]),
});

const layouts = new Map([
  ['a37756b8880998f727a126d024ab42fc0bc9b68b0437f7fbc5834e24deb3bcce', carnival],
]);
const knownSizes = new Set([...layouts.values()].map(({ byteLength }) => byteLength));

export function layoutForPdfSha(sha) {
  return typeof sha === 'string' ? layouts.get(sha.toLowerCase()) : undefined;
}

export function mayContainKnownPdfLayout(byteLength) {
  return knownSizes.has(byteLength);
}

export async function layoutForPdfBytes(bytes) {
  if (!mayContainKnownPdfLayout(bytes.byteLength) || !globalThis.crypto?.subtle) return undefined;
  const digest = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', bytes));
  const sha = Array.from(digest, value => value.toString(16).padStart(2, '0')).join('');
  return layoutForPdfSha(sha);
}

/** Match only an explicitly selected range wholly contained in one printed part. */
export function pdfLayoutPart(layout, sourcePages) {
  if (!layout || !Array.isArray(sourcePages) || !sourcePages.length) return undefined;
  return layout.parts.find(part => sourcePages.every(page => part.pages.includes(page)));
}
