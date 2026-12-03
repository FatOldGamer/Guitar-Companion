import { MAX_PDF_PAGES } from './pdf-limits.mjs';

const methods = { 'pdf-title': 'PDF-eigenschap', 'page-text': 'PDF-tekst', 'scan-header': 'kop van de scan' };

function verifiedEntry(entry, sourcePages, { title = false } = {}) {
  if (!entry || !Object.hasOwn(methods, entry.method)) return null;
  const { method, page } = entry;
  if (method === 'pdf-title') return title ? { method } : null;
  if (
    !Number.isInteger(page) ||
    page < 1 ||
    page > MAX_PDF_PAGES ||
    (sourcePages.length && page !== sourcePages[0])
  ) {
    return null;
  }
  return { method, page };
}

function applyPartLabel(score, entry, sourcePages) {
  const [part, second] = score.parts;
  if (second || !part || part.name !== 'Voice' || part.instrument !== 'other') return null;
  if (part.program !== undefined && part.program !== 53) return null;
  if (entry?.value !== 'Gitaar' || entry.method !== 'page-text') return null;
  const provenance = verifiedEntry(entry, sourcePages);
  if (!provenance) return null;
  part.name = entry.value;
  return { ...provenance, value: entry.value };
}

export function applyPdfHeader(score, header, sourcePages) {
  if (!header || score.recognition?.sourceVerified) return;
  const titleEvidence = verifiedEntry(header.title, sourcePages, { title: true });
  const title = header.title?.value;
  const tempoEvidence = verifiedEntry(header.tempo, sourcePages);
  const bpm = header.tempo?.value;
  const evidence = {};
  if (titleEvidence && typeof title === 'string' && title.trim() && title.length <= 160 && !/[\u0000-\u001f\u007f]/u.test(title)) {
    score.title = title.trim();
    evidence.title = { ...titleEvidence, value: score.title };
  }
  if (tempoEvidence && Number.isFinite(bpm) && bpm >= 15 && bpm <= 1000) {
    score.tempo = bpm;
    score.tempoMap = [{ beat: 0, bpm }, ...score.tempoMap.filter((point) => point.beat > 0)];
    evidence.tempo = { ...tempoEvidence, value: bpm };
  }
  const partName = applyPartLabel(score, header.partName, sourcePages);
  if (partName) evidence.partName = partName;
  if (!Object.keys(evidence).length) return;
  score.recognition.pdfHeader = evidence;
  const location = ({ method, page }) => `${methods[method]}${page ? ` op pagina ${page}` : ''}`;
  if (evidence.title) score.warnings.push(`Titel gelezen uit ${location(evidence.title)}.`);
  if (evidence.tempo) score.warnings.push(`Begintempo ${bpm} BPM gelezen uit ${location(evidence.tempo)}.`);
  if (partName) score.warnings.push(`Partijnaam Gitaar gelezen uit ${location(partName)}.`);
}
