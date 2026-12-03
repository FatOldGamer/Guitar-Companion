'use strict';

const path = require('node:path');
const { MAX_PDF_BYTES, MAX_PDF_PAGES } = require('../src/pdf-limits.mjs');
const { omrExportPages } = require('./omr-book.cjs');
const { recoverPdfChords } = require('./pdf-chords.cjs');

function exportNumber(result, separate) {
  const movement = /\.mvt(\d+)\.(?:mxl|musicxml)$/i.exec(result);
  return movement ? Number(movement[1]) : separate || /\.mvt[^.]*\.(?:mxl|musicxml)$/i.test(result) ? null : 1;
}

function usePageEvidence(entry, entries) {
  return entry.sourcePages?.length && entries.every((other) =>
    other === entry || (other.sourcePages && !other.sourcePages.some((page) => entry.sourcePages.includes(page))));
}

async function recoverPageDetails({ source, result, pages, home, runtimeHome, signal, warnings }) {
  try {
    const recovery = await recoverPdfChords({
      inputPath: source, resultPath: result, selectedPages: pages, audiverisHome: home, runtimeHome, signal,
    });
    warnings.push(...(recovery?.warnings || []));
    return {
      pdfChords: recovery?.parts, pdfMeasureJoins: recovery?.joins, pdfFirstMeasureLabel: recovery?.firstMeasureLabel,
      pdfMeasurePositions: recovery?.positions, pdfHeader: recovery?.header,
    };
  } catch (error) {
    console.warn('PDF-akkoordtekst kon niet worden uitgelezen:', error.message);
    warnings.push('De akkoordtekst kon niet rechtstreeks uit deze PDF worden gelezen. Controleer de herkende akkoorden aan de bron.');
    return {};
  }
}

async function readPageMap({ source, books, readBounded, requestedPages, runtimeHome, signal }) {
  if (!source || books.length !== 1) return null;
  try {
    return omrExportPages(await readBounded(books[0], { signal, maximum: MAX_PDF_BYTES }), { requestedPages, runtimeHome });
  } catch {
    signal.throwIfAborted();
    return null;
  }
}

function describeExports(files, mapping, fallbackPages, skippedPages, warnings) {
  const sorted = [...files].sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  const separate = sorted.length > 1 || (mapping?.movements.size ?? 0) > 1;
  const entries = sorted.map((result) => {
    const number = exportNumber(result, separate);
    const pageSequence = mapping?.movements.get(number) ?? (!separate ? fallbackPages : undefined);
    return { result, number, pageSequence, sourcePages: pageSequence && [...new Set(pageSequence)] };
  });
  const foundNumbers = new Set(entries.map(({ number }) => number));
  const missing = mapping ? [...mapping.movements.keys()].filter(number => !foundNumbers.has(number)) : [];
  const missingPages = [...new Set(missing.flatMap((number) => mapping.movements.get(number)))].sort((a, b) => a - b);
  const unavailable = [...new Set([...skippedPages, ...(mapping?.skippedPages ?? []), ...(mapping?.incompletePages ?? [])])].sort((a, b) => a - b);
  const runWarnings = [...warnings];
  if (missing.length) {
    runWarnings.push(`Audiveris leverde geen bewerkbaar bestand voor ${missing.length} herkende onderdelen op bronpagina’s ${missingPages.join(', ')}.`);
  }
  if (unavailable.length && !skippedPages.length) {
    runWarnings.push(`Bronpagina’s ${unavailable.join(', ')} leverden geen bewerkbare noten op. Bekijk deze pagina’s in de originele PDF.`);
  }
  if (mapping?.unmappedPages.length) {
    runWarnings.push(`Audiveris koppelde de muziek van bronpagina’s ${mapping.unmappedPages.join(', ')} slechts gedeeltelijk aan de uitvoer.`);
  }
  return { entries, separate, runWarnings, doubtful: Boolean(unavailable.length || missing.length || mapping?.unmappedPages.length) };
}

async function readScoreExport(entry, index, state, options) {
  const { entries, separate, runWarnings, doubtful, textBudget } = state;
  const { source, requestedPages, home, runtimeHome, signal, readBounded, rasterizedPages, skippedPages, name, partial, jobId } = options;
  signal.throwIfAborted();
  const { result, pageSequence, sourcePages } = entry;
  const warnings = [...runWarnings];
  const details = source && (!separate || usePageEvidence(entry, entries)) && !textBudget.aborted
    ? await recoverPageDetails({
      source, result, pages: sourcePages ?? requestedPages, home, runtimeHome, signal: textBudget, warnings,
    }) : {};
  const raster = rasterizedPages.filter((page) => sourcePages?.includes(page));
  const bytes = await readBounded(result, { signal });
  return {
    name: path.parse(name).name + (entries.length > 1 ? ` – Deel ${index + 1}` : '') + path.extname(result),
    bytes,
    recognition: {
      partial: partial || doubtful || Boolean(raster.length), jobId,
      ...(sourcePages ? { sourcePages } : separate ? { sourcePages: [] } : {}),
      ...(pageSequence?.length !== sourcePages?.length ? { pageSequence } : {}),
      ...(raster.length ? { rasterized: true, rasterizedPages: raster } : {}),
      ...(skippedPages.length && sourcePages?.length ? { recovered: true, skippedPages } : {}),
    },
    warnings,
    ...details,
  };
}

async function readOmrExportSet({ files, fallbackPages, skippedPages = [], rasterizedPages = [], warnings, onCheck, ...options }) {
  if (files.length > MAX_PDF_PAGES) throw Error('De notenherkenner vond meer dan 500 scoreonderdelen. Kies een kleiner paginabereik.');
  const mapping = await readPageMap(options);
  const state = describeExports(files, mapping, fallbackPages, skippedPages, warnings);
  const { entries } = state, { source, signal } = options;
  if (source) onCheck();
  state.textBudget = AbortSignal.any([signal, AbortSignal.timeout(30000)]);
  let returnedBytes = 0;
  const extractions = [];
  for (const [index, entry] of entries.entries()) {
    const result = await readScoreExport(entry, index, state, { ...options, skippedPages, rasterizedPages });
    returnedBytes += result.bytes.length;
    if (returnedBytes > MAX_PDF_BYTES) throw Error('Samen zijn de herkende muziekbestanden groter dan 96 MB. Kies een kleiner paginabereik.');
    extractions.push(result);
  }
  const [first, ...additionalScores] = extractions;
  return { ...first, ...(additionalScores.length ? { additionalScores } : {}) };
}

module.exports = { readOmrExportSet };
