import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

const [file, output] = process.argv.slice(2);
assert.ok(file && output, 'Geef de PDF uit de Rock-proef en de gewenste JSON-uitvoer op.');

async function measureTabPosition(document, pageNumber, measure, fret) {
  const page = await document.getPage(pageNumber);
  const content = await page.getTextContent();
  const textItems = content.items.filter((item) => item.str?.trim()).map(({ str, transform }) => ({
    text: str.trim(), x: transform[4], y: transform[5],
  }));
  const label = textItems.find(({ text }) => text === measure);
  const footer = textItems.find(({ text }) => text === `${pageNumber} / ${document.numPages}`);
  assert.ok(label && footer, `Maat ${measure} en paginavoet op pagina ${pageNumber}.`);
  const tab = textItems.find(({ text, x, y }) => text === fret && x > label.x && y < label.y && y > footer.y);
  assert.ok(tab, `TAB-fret ${fret} staat tussen maat ${measure} en de paginavoet.`);
  return { measure: label, tab, footer, explainsAccidentals: textItems.some(({ text }) => text === 'Kruisen staan bij de noten.') };
}

const document = await getDocument({ data: new Uint8Array(await readFile(file)) }).promise;
try {
  assert.equal(document.numPages, 2);
  const first = await measureTabPosition(document, 1, '1', '3');
  const last = await measureTabPosition(document, 2, '24', '14');
  assert.equal(first.explainsAccidentals, true);
  await writeFile(output, JSON.stringify({ pages: document.numPages, first, last }, null, 2) + '\n');
} finally {
  await document.destroy();
}
