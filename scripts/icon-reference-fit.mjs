import assert from 'node:assert/strict';

export const inner = (svg) => svg.slice(svg.indexOf('>') + 1, svg.lastIndexOf('</svg>')).trim();
export const attribute = (svg, key) => new RegExp(`\\b${key}="([^"]+)"`).exec(svg.slice(0, svg.indexOf('>')))?.[1];

const fitGroup = (x, factor) => `<g transform="translate(${x} 12) scale(${factor}) translate(${-x} -12)">`;

/** Forward only the sizing change to the independently supplied vector drawing. */
export function referenceWithSmallFit(svg, fit, small) {
  if (small === undefined || fit === small) return svg;
  const drawing = inner(svg);
  const midpoint = Number(attribute(svg, 'viewBox').split(' ')[2]) / 2;
  const before = fitGroup(midpoint, fit);
  let artwork = drawing;
  if (fit < 1) {
    assert.ok(drawing.startsWith(before) && drawing.endsWith('</g>'), 'De oorspronkelijke inpasgroep wijkt af.');
    artwork = drawing.slice(before.length, -4);
  }
  return svg.slice(0, svg.indexOf('>') + 1) + fitGroup(midpoint, small) + artwork + '</g></svg>';
}

export function confirmIconReferenceHtml(html, artwork) {
  const keys = ['BASE', 'ALIAS', 'GENRE', 'MIN_SIZE', 'RECIPE', 'FIT', 'ENDS'];
  for (const key of keys) {
    const source = new RegExp(`^const ${key}\\s*=\\s*(.+?);\\s*$`, 'm').exec(html)?.[1];
    assert.ok(source, `De referentiepagina mist ${key}.`);
    assert.deepEqual(JSON.parse(source), artwork[key], `De referentiepagina wijkt af in ${key}.`);
  }
  return keys;
}
