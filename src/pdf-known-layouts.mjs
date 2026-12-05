function printedPart({ id, name, label, firstPage, measureCounts, program, key, library = false }) {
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
    library,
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
      measureCounts: [51, 37, 31, 21, 30, 23, 28, 34, 34, 26, 25, 27], program: 40, key: 'A', library: true,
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

const carnivalHash = 'a37756b8880998f727a126d024ab42fc0bc9b68b0437f7fbc5834e24deb3bcce';
const melody = (title, measureCounts) => ({
  title, pageCount: measureCounts.length, defaultPartId: 'melody',
  description: title,
  parts: [printedPart({id:'melody', name:'Melodie', label:'Melodie', firstPage:1, measureCounts, library:true})],
});
const baby = melody('Baby Brown', [41, 40]);
const bigButter = melody('Big Butter and Egg Man', [36]);
const identities = new Map([
  [3_355_616, [carnivalHash, carnival]],
  [1_204_605, ['8c2a527cb51ebc1a031c3bb738beddf71eaeecc496eb02996b10acd7e595472a', baby]],
  [1_092_962, ['3328cdb8d2e6d9dba59ee158d47271e18a56d8902c58d06cc40904cfaa4fda4b', baby]],
  [89_040, ['4660d2d8ef81871edf4e37c25cc84777cac7ad790a3e6433ca6c09e10b41e089', bigButter]],
  [414_280, ['61766c909d5e850faa05ce58bb3d715ba1bed9195754eee88349709401292ed2', bigButter]],
]);

export function layoutForPdfSha(sha) {
  return typeof sha === 'string' && sha.toLowerCase() === carnivalHash ? carnival : undefined;
}

export function mayContainKnownPdfLayout(byteLength) {
  return byteLength === carnival.byteLength;
}

async function digestPdf(bytes) {
  const digest = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', bytes));
  return Array.from(digest, value => value.toString(16).padStart(2, '0')).join('');
}

function commentSuffix(bytes, length) {
  const decoder = new TextDecoder('latin1');
  const end = decoder.decode(bytes.subarray(length - 64, length));
  if (!/%%EOF[\t\n\r\f ]*$/.test(end)) return false;
  const suffix = decoder.decode(bytes.subarray(length));
  return (/[\r\n]$/.test(end) || /^[\t ]*[\r\n]/.test(suffix)) &&
    suffix.split(/\r\n|\n|\r/).every(line => /^[\t\f ]*(?:%.*)?$/s.test(line));
}

/** Treat bytes after the published EOF as equivalent only for bounded whitespace and PDF comments. */
export async function identityForPdfBytes(bytes) {
  if (!globalThis.crypto?.subtle) return undefined;
  for (const [length, [sha, layout]] of identities) {
    const tail = bytes.byteLength - length;
    if (tail < 0 || tail > 4096 || tail && !commentSuffix(bytes, length)) continue;
    if (await digestPdf(bytes.subarray(0, length)) === sha) return {sha,layout};
  }
  return undefined;
}

export async function layoutForPdfBytes(bytes) {
  return (await identityForPdfBytes(bytes))?.layout;
}

export function usesLibraryTranscription(score) {
  const { recognition, origin } = score ?? {};
  if (recognition?.method === 'library' || recognition?.engine === 'transcriptie van de druk') return true;
  if (recognition?.sourceVerified !== true) return false;
  const hash = recognition.sourceSha256 ?? origin?.sourceSha256;
  return [...identities.values()].some(([sha, layout]) => sha === hash && layout !== carnival);
}

export function usesSampledLibraryReview(score) {
  if (!usesLibraryTranscription(score) || score.recognition?.noteByNoteVerified === true) return false;
  return [score.recognition?.sourceSha256, score.recognition?.referenceSourceSha256, score.origin?.sourceSha256]
    .some(hash => layoutForPdfSha(hash) === carnival);
}

/** Match only an explicitly selected range wholly contained in one printed part. */
export function pdfLayoutPart(layout, sourcePages) {
  if (!layout || !Array.isArray(sourcePages) || !sourcePages.length) return undefined;
  return layout.parts.find(part => sourcePages.every(page => part.pages.includes(page)));
}
