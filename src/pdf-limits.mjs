export const MAX_PDF_MB = 96;
export const MAX_PDF_BYTES = MAX_PDF_MB * 1024 * 1024;
export const MAX_PDF_PAGES = 500;
export const PDF_PREVIEW_PROBE_PAGES = 6;
export const MAX_EMBEDDED_SOURCE_BYTES = 20 * 1024 * 1024;
export const MAX_SOURCE_REFERENCE_BYTES = 2 * MAX_PDF_BYTES;

export function pdfRecognitionBudgetMs(pages) {
  if (!Number.isInteger(pages) || pages < 1 || pages > MAX_PDF_PAGES) {
    throw new Error('Gebruik het aantal gekozen PDF-pagina’s voor de herkenningstijd.');
  }
  return Math.max(360_000, 180_000 + 75_000 * pages);
}
