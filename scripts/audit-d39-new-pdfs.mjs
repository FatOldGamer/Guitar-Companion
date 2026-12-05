import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { XMLParser } from 'fast-xml-parser';
import { unzipSync } from 'fflate';
import { importMusic } from '../src/sources.mjs';
import { identityForPdfBytes } from '../src/pdf-known-layouts.mjs';
import { sourceWorkspaceSnapshot } from '../src/renderer/d5-source-model.mjs';

const frozen = {
  plan: '1b9d267b4e0114c5810e52ae1f46e19ce546b4294b8fb6254391452d807730e6',
  print: '2169dd17355762b7ccd0945f072150b81f92680f46923c0a1899cca02a406e98',
  protocol: 'd781722b42970e4a5869c5cac52b07acae3cd20b3b2b04526ceb4bfe4e739fe4',
};
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const list = value => Array.isArray(value) ? value : value === undefined ? [] : [value];
const xmlParser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: '@', parseTagValue: false });
const decoder = new TextDecoder();
const readJson = async file => JSON.parse((await readFile(file, 'utf8')).replace(/^\uFEFF/u, ''));

function nativeMusic(bytes, name) {
  if (!name.endsWith('.mxl')) return xmlParser.parse(decoder.decode(bytes))['score-partwise'];
  const entries = unzipSync(bytes);
  const container = decoder.decode(entries['META-INF/container.xml']);
  const xmlName = /full-path="([^"<>]+)"/u.exec(container)?.[1];
  assert.ok(xmlName && entries[xmlName], 'De MXL mist zijn MusicXML.');
  return xmlParser.parse(decoder.decode(entries[xmlName]))['score-partwise'];
}

function spans(edges) {
  const first = edges[0], width = edges.at(-1) - first;
  return edges.slice(1).map((right, index) => ({ left: (edges[index] - first) / width, right: (right - first) / width }));
}

function rawSystems(part) {
  const systems = [];
  for (const [index, bar] of list(part.measure).entries()) {
    if (!systems.length || list(bar.print).some(item => item['@new-system'] === 'yes' || item['@new-page'] === 'yes')) {
      systems.push([]);
    }
    const width = Number(bar['@width']);
    if (width > 0) {
      systems.at(-1).push({
        index, width, label: String(bar['@number']),
        group: Number(bar.attributes?.['measure-style']?.['multiple-rest']) || null,
        rawHeads: list(bar.note).filter(note => Object.hasOwn(note, 'pitch') && !Object.hasOwn(note, 'grace')).length,
      });
    }
  }
  return systems.map(rows => {
    const edges = [0];
    for (const row of rows) edges.push(edges.at(-1) + row.width);
    return spans(edges).map((extent, index) => ({ ...rows[index], ...extent }));
  });
}

function overlap(a, b) {
  return Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
}

const width = x => x.right - x.left;
const fit = (a, b) => overlap(a, b) / Math.max(width(a), width(b));
const close = (a, b) => fit(a, b) >= .62;
const reaches = (a, b) => overlap(a, b) / Math.min(width(a), width(b)) > .60;
const centre = extent => (extent.left + extent.right) / 2;

function matchSpans(source, recognition) {
  const matches = new Map(), claimed = new Set();
  for (const [index, bar] of source.entries()) {
    const peers = recognition.filter(candidate => close(candidate, bar));
    if (peers.length !== 1) continue;
    const [peer] = peers;
    if (source.filter(candidate => close(candidate, peer)).length !== 1) continue;
    if (Math.abs(centre(bar) - centre(peer)) > .30 * Math.min(width(bar), width(peer))) continue;
    matches.set(index, { peers, method: 'maatstrepen' });
    claimed.add(peer.index);
  }
  for (const [index, bar] of source.entries()) {
    if (matches.has(index)) continue;
    const peers = recognition.filter(candidate => !claimed.has(candidate.index) && reaches(bar, candidate));
    if (peers.length !== 2 || peers.some(peer => source.filter(other => reaches(other, peer)).length !== 1)) continue;
    if (!close(bar, { left: peers[0].left, right: peers[1].right })) continue;
    if (!(matches.has(index - 1) || index === 0) || !(matches.has(index + 1) || index === source.length - 1)) continue;
    matches.set(index, { peers, method: 'extra maatstreep binnen bevestigd maatvak' });
    for (const peer of peers) claimed.add(peer.index);
  }
  return matches;
}

function actualLocations(imported, rawPart) {
  const part = imported.parts.find(candidate => candidate.id === rawPart['@id']);
  if (!part) return null;
  const model = sourceWorkspaceSnapshot({ source: imported, score: imported, partId: part.id });
  const byMeasure = new Map(model.issues.map(issue => [issue.measure, issue.reasons]));
  const byLabel = Map.groupBy(model.grid.map((bar, index) => ({ bar, index })), ({ bar }) => String(bar.label));
  return (candidate, system) => {
    const found = (byLabel.get(candidate.label) ?? []).filter(({ bar }) => bar.sourceSystem === system);
    if (found.length !== 1) return null;
    const [{ bar, index }] = found;
    const heads = part.notes.filter(note => !note.grace && !note.unpitched && note.beat >= bar.start - 1e-6 &&
      note.beat < bar.start + bar.length - 1e-6).length;
    return {
      label: candidate.label, index, heads, rawHeads: candidate.rawHeads, group: candidate.group,
      rawExtent: { left: candidate.left, right: candidate.right },
      reasons: byMeasure.get(index) ?? [], location: model.location(index),
    };
  };
}

function compareSystem(printed, raw, system, page, location) {
  assert.equal(printed.edges.length, printed.heads.length + 1);
  const bounds = spans(printed.edges);
  const matches = matchSpans(bounds, raw);
  return bounds.map((box, index) => {
    const row = { page, system, box: index + 1, sourceExtent: box, expectedHeads: printed.heads[index], expectedRestGroup: printed.groups[index + 1] ?? null };
    const match = matches.get(index);
    if (!location || !match) return { ...row, outcome: 'onzekere maatkoppeling' };
    const actual = match.peers.map(peer => location(peer, system));
    if (actual.some(item => !item)) return { ...row, outcome: 'geen unieke herkende maat' };
    const heads = actual.reduce((total, part) => total + part.heads, 0), group = actual[0].group;
    const [low, high] = Array.isArray(row.expectedHeads) ? row.expectedHeads : [row.expectedHeads, row.expectedHeads];
    const faults = [...(heads < low || heads > high ? ['aantal nootkoppen'] : []),
      ...(row.expectedRestGroup !== null && row.expectedRestGroup !== group && !(row.expectedRestGroup === 1 && heads === 0) ? ['duur van de rustgroep'] : []),
      ...(actual.length > 1 ? ['extra maatstreep'] : [])];
    const reasons = [...new Set(actual.flatMap(item => item.reasons))];
    return { ...row, outcome: faults.length ? 'afwijkend' : 'geen afwijking op gemeten kenmerken',
      match: match.method, measureFit: fit(box, { left: match.peers[0].left, right: match.peers.at(-1).right }),
      actual, heads, group, faults, marked: reasons.length > 0, reasons };
  });
}

async function compareCase(fixture, trial, systems, capture) {
  assert.deepEqual(trial.pages, fixture.pages);
  assert.equal(trial.sha256, fixture.sha256);
  const original = new Uint8Array(await readFile(fixture.file));
  assert.equal(sha(original), fixture.sha256);
  assert.equal(await identityForPdfBytes(original), undefined, 'De proef gebruikt geen bibliotheektranscriptie.');
  const [page] = fixture.pages;
  if (!trial.music) return { id: fixture.id, page, status: trial.status, error: trial.error,
    rows: systems.flatMap((sys, i) => sys.heads.map((_, box) => ({ page, system: i + 1, box: box + 1, outcome: 'geen herkende pagina' }))) };
  const raw = new Uint8Array(await readFile(path.join(capture, trial.music.rawFile)));
  assert.equal(sha(raw), trial.music.rawSha256);
  const imported = await importMusic({ name: path.basename(fixture.file), bytes: original }, {
    pdfMode: 'recognize', pages: String(page), recognize: async () => ({ ...trial.music, bytes: raw }),
  });
  assert.equal(imported.recognition.engine, 'lokale notenherkenning');
  const parts = list(nativeMusic(raw, trial.music.rawFile).part);
  const rawPart = parts.length === 1 ? parts[0] : null;
  const projections = rawPart ? rawSystems(rawPart) : [];
  const location = rawPart && projections.length === systems.length ? actualLocations(imported, rawPart) : null;
  return { id: fixture.id, file: fixture.file, sourceSha256: fixture.sha256, page,
    fragment: fixture.fragment, status: trial.status, rawSha256: trial.music.rawSha256,
    rawSystemCount: projections.length, printedSystemCount: systems.length,
    rows: systems.flatMap((system, index) => compareSystem(system, projections[index] ?? [], index + 1, page, location)) };
}

function counts(rows) {
  const faults = rows.filter(row => row.outcome === 'afwijkend');
  const comparable = rows.filter(row => typeof row.marked === 'boolean');
  return { printed: rows.length, comparable: comparable.length, uncertain: rows.length - comparable.length,
    faulty: faults.length, markedFaulty: faults.filter(row => row.marked).length,
    markedOther: comparable.filter(row => row.marked && !row.faults.length).length };
}

function wilson(marked, sampleSize) {
  if (!sampleSize) return null;
  const p = marked / sampleSize, z = 1.95996398454, z2 = z * z;
  const midpoint = (p + z2 / (2 * sampleSize)) / (1 + z2 / sampleSize);
  const offset = (z * Math.sqrt(p * (1 - p) / sampleSize + z2 / (4 * sampleSize ** 2))) / (1 + z2 / sampleSize);
  return [Math.max(0, midpoint - offset), Math.min(1, midpoint + offset)];
}

const formatPercent = value => (100 * value).toLocaleString('nl-NL', { maximumFractionDigits: 1 }) + '%';

function markdown(report) {
  const { totals, recall, wilson95, stricterFit } = report;
  return `# D39 · Onafhankelijke PDF-proef

Van **${totals.faulty} aantoonbaar afwijkende locaties** kregen er **${totals.markedFaulty} een melding${recall === null ? '' : ` (${formatPercent(recall)})`}**. Doel 95%. Dat doel ${report.meets95PercentTarget ? 'is gehaald' : 'is niet gehaald'} op de gemeten locaties.

| Fragment | Gedrukt | Gekoppeld | Afwijkend | Gemeld | Onzeker |
| --- | ---: | ---: | ---: | ---: | ---: |
${report.cases.map(trial => `| ${trial.id}, p. ${trial.page} | ${trial.counts.printed} | ${trial.counts.comparable} | ${trial.counts.faulty} | ${trial.counts.markedFaulty} | ${trial.counts.uncertain} |`).join('\n')}

De proef gebruikte zes vooraf vastgelegde bronfragmenten uit PDF’s buiten de bibliotheek. De koppeling gebruikt gemeten maatstrepen en de MusicXML-indeling per systeem. Afwijking betekent een aantoonbaar verschil in aantal gewone nootkoppen, een meermaatsrust of een extra maatstreep binnen een geankerde gedrukte maat. De op het blad geladen koppen bepalen de uitkomst. Ter controle staat het aantal koppen uit de ruwe herkenning ernaast in het JSON-bestand. Gelijke aantallen zeggen niets over de volledige toonhoogte, duur of speeltekens. Bij ${totals.markedOther} gekoppelde locaties zonder afwijking op de gemeten kenmerken stond wel een melding. Deze locaties zijn inhoudelijk niet volledig gevalideerd.

${wilson95 ? `Indicatief 95%-Wilson-interval binnen deze selectie ${wilson95.map(formatPercent).join('–')}. De maten uit een PDF hangen onderling samen. De proef levert daarom geen algemene foutmarge voor alle PDF’s. ` : ''}${totals.faulty < 40 ? 'Het beoogde aantal van veertig onafhankelijk bevestigde afwijkende plekken is niet bereikt. ' : ''}Onzekere koppelingen tellen buiten teller en noemer.

Als de maatvakken minstens 75% moeten overlappen, krijgt ${stricterFit.markedFaulty} van ${stricterFit.faulty} afwijkende locaties een melding. Deze gevoeligheidscontrole verandert de hoofdmeting niet.

Ruwe herkenner uit portable ${report.nativeVersion}. Reviewroute ${report.reviewVersion}.${report.portableSha256 ? ` SHA-256 van de portable \`${report.portableSha256}\`.` : ''} Details per plek staan in herkenningsdekking.json. Het vooraf bevroren protocol, bronplan en de handmatige telling hebben elk een eigen SHA-256.
`;
}

const [data, capture, output] = process.argv.slice(2).map(value => path.resolve(value));
assert.ok(data && capture && output, 'Geef de map met bronnen, native uitvoer en resultaatmap mee.');
const names = { plan: 'bronplan.json', print: 'gedrukte-maten.mjs', protocol: 'protocol.md' };
for (const [field, filename] of Object.entries(names)) assert.equal(sha(await readFile(path.join(data, filename))), frozen[field]);
const [{ printedSystems }, plan, native, pkg] = await Promise.all([
  import(pathToFileURL(path.join(data, names.print)).href), readJson(path.join(data, names.plan)),
  readJson(path.join(capture, 'herkenning.json')), readJson(new URL('../package.json', import.meta.url)),
]);
assert.ok(native.packaged && native.status === 'passed');
assert.deepEqual(native.cases.map(trial => trial.id), plan.map(trial => trial.id));
const cases = [];
for (const [index, fixture] of plan.entries()) {
  const result = await compareCase(fixture, native.cases[index], printedSystems[fixture.id], capture);
  cases.push({ ...result, counts: counts(result.rows) });
}
const rows = cases.flatMap(trial => trial.rows);
const totals = counts(rows);
const recall = totals.faulty ? totals.markedFaulty / totals.faulty : null;
const report = { nativeVersion: native.version, reviewVersion: pkg.displayVersion, portableSha256: native.portableSha256 ?? null, corpusSha256: frozen,
  totals, recall, target: .95, meets95PercentTarget: recall !== null && recall >= .95,
  wilson95: wilson(totals.markedFaulty, totals.faulty), stricterFit: counts(rows.filter(row => row.measureFit >= .75)), cases };
await mkdir(output, { recursive: true });
await writeFile(path.join(output, 'herkenningsdekking.json'), JSON.stringify(report, null, 2) + '\n');
await writeFile(path.join(output, 'Herkenningsproef.md'), markdown(report));
console.log(JSON.stringify({ totals, recall, meets95PercentTarget: report.meets95PercentTarget }));
